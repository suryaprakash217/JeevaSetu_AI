"""
Triage agent — ReAct-style reasoning loop.

Flow:
  1. Extract structured symptoms (LLM tool call — IBM Granite)
  2. Rule-based risk floor check (fast, fully offline)
  3. LLM risk classification — 4-level scale (IBM Granite)
  4. Merge results (conservative: higher severity wins)
  5. Return structured TriageOutput with full agent trace

4-level scale: green | yellow | orange | red

SAFETY CONTRACT:
  - disclaimer is ALWAYS hard-coded — never LLM-generated
  - requires_human_review is True for yellow/orange/red always
  - escalation_required is True only for red
  - No disease names in output
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

import structlog

from app.ai.base import AIProvider, AIMessage
from app.ai.prompts import (
    SYSTEM_TRIAGE,
    SYMPTOM_EXTRACTION_PROMPT,
    TRIAGE_CLASSIFICATION_PROMPT,
)
from app.risk.classifier import classify_risk_rule_based, merge_results
from app.risk.severity import SeverityResult, SEVERITY_ORDER

logger = structlog.get_logger(__name__)

# ── Hard-coded disclaimers (never LLM-generated) ──────────────────────────────

DISCLAIMER_EN = (
    "⚠️ This is a preliminary AI-assisted triage assessment, not a medical diagnosis. "
    "It does not replace evaluation by a qualified healthcare professional. "
    "Always consult a doctor or visit your nearest PHC for any health concerns."
)
DISCLAIMER_GU = (
    "⚠️ આ એક પ્રારંભિક AI-સહાયિત ટ્રાઇએજ મૂલ્યાંકન છે, તબીબી નિદાન નથી. "
    "આ લાયક આરોગ્ય વ્યાવસાયિક દ્વારા મૂલ્યાંકનનો વિકલ્પ નથી. "
    "કોઈ પણ સ્વાસ્થ્ય ચિંતા માટે ડૉક્ટરની સલાહ લો."
)
DISCLAIMER_HI = (
    "⚠️ यह एक प्रारंभिक AI-सहायता ट्राइएज मूल्यांकन है, चिकित्सा निदान नहीं। "
    "यह किसी योग्य स्वास्थ्य पेशेवर द्वारा मूल्यांकन का विकल्प नहीं है। "
    "किसी भी स्वास्थ्य संबंधी चिंता के लिए डॉक्टर से परामर्श करें।"
)

DISCLAIMERS: dict[str, str] = {"en": DISCLAIMER_EN, "gu": DISCLAIMER_GU, "hi": DISCLAIMER_HI}


# ── Output schema ─────────────────────────────────────────────────────────────

@dataclass
class TriageOutput:
    """
    Structured triage result — the canonical schema returned by the agent.

    JSON shape (matches frontend TriageResultSchema):
    {
      "risk_level":           "green" | "yellow" | "orange" | "red",
      "symptoms":             ["symptom 1", ...],
      "duration":             "3 days" | null,
      "warning_signs":        ["chest pain", ...],
      "recommended_action":   "single most important action",
      "recommendations":      ["step 1", ...],
      "reasoning":            ["reason 1", ...],
      "requires_human_review": true,
      "escalation_required":  false,
      "disclaimer":           "ALWAYS hard-coded",
      "confidence":           0.82,
      "source":               "hybrid" | "ibm_granite" | "rule_based",
      "ai_provider":          "ibm_granite" | "fallback",
      "agent_trace":          [...],
      "symptoms_structured":  {...}
    }
    """
    risk_level: str                        # green | yellow | orange | red
    symptoms: list[str]                    # flat list for display
    duration: str | None
    warning_signs: list[str]
    recommended_action: str                # single headline action
    recommendations: list[str]
    reasoning: list[str]                   # explainability chain
    requires_human_review: bool            # always True for yellow/orange/red
    escalation_required: bool              # True only for red
    disclaimer: str                        # ALWAYS hard-coded
    confidence: float
    source: str                            # rule_based | ibm_granite | hybrid
    ai_provider: str
    symptoms_structured: dict[str, Any] | None
    agent_trace: list[dict[str, Any]]


# ── Agent ─────────────────────────────────────────────────────────────────────

async def run_triage_agent(
    symptoms_raw: str,
    locale: str = "gu",
    provider: AIProvider | None = None,
) -> TriageOutput:
    """
    Main triage agent entry point.
    provider is injected (FastAPI DI or tests) — never instantiated here.
    """
    start = time.monotonic()
    trace: list[dict[str, Any]] = []
    locale = locale if locale in DISCLAIMERS else "en"
    disclaimer = DISCLAIMERS[locale]

    def record(step: int, action: str, inp: str, obs: str) -> None:
        trace.append({
            "step": step,
            "action": action,
            "input": inp[:600],
            "observation": obs[:600],
            "elapsed_ms": int((time.monotonic() - start) * 1000),
        })

    # ── Step 1: Extract structured symptoms via LLM ───────────────────────────
    structured: dict[str, Any] | None = None
    ai_provider_name = "rule_based"

    if provider is not None:
        try:
            messages = [
                AIMessage(role="system", content=SYSTEM_TRIAGE),
                AIMessage(
                    role="user",
                    content=SYMPTOM_EXTRACTION_PROMPT.format(
                        locale=locale, symptoms=symptoms_raw
                    ),
                ),
            ]
            structured = await provider.complete_json(messages, temperature=0.1)
            ai_provider_name = provider.provider_name
            record(1, "extract_symptoms", symptoms_raw, str(structured)[:400])
            logger.info("triage.extract_symptoms.ok", provider=ai_provider_name)
        except Exception as exc:
            logger.warning("triage.extract_symptoms.failed", error=str(exc))
            record(1, "extract_symptoms", symptoms_raw, f"FAILED: {exc}")

    # ── Step 2: Rule-based safety floor (always runs) ─────────────────────────
    rule_result = classify_risk_rule_based(symptoms_raw, structured)
    record(
        2, "rule_based_classify",
        f"raw={symptoms_raw[:200]}",
        f"severity={rule_result.severity} conf={rule_result.confidence:.2f}",
    )

    # ── Step 3: LLM classification — skip if rule gives confident RED ─────────
    final_result = rule_result

    if provider is not None and not (
        rule_result.risk_level == "red" and rule_result.confidence >= 0.90
        if hasattr(rule_result, "risk_level") else
        rule_result.severity == "red" and rule_result.confidence >= 0.90
    ):
        try:
            context = str(structured) if structured else f"Raw symptoms: {symptoms_raw}"
            messages = [
                AIMessage(role="system", content=SYSTEM_TRIAGE),
                AIMessage(
                    role="user",
                    content=TRIAGE_CLASSIFICATION_PROMPT.format(
                        symptoms_context=context
                    ),
                ),
            ]
            llm_raw = await provider.complete_json(messages, temperature=0.2)

            # Map LLM output to SeverityResult (handles both old and new field names)
            risk_level = llm_raw.get("risk_level") or llm_raw.get("severity", "yellow")
            llm_result = SeverityResult(
                severity=risk_level,
                rationale=" | ".join(llm_raw.get("reasoning", [])) or llm_raw.get("rationale", ""),
                recommendations=llm_raw.get("recommendations", []),
                warning_signs=llm_raw.get("warning_signs", []),
                escalation_required=llm_raw.get("escalation_required", False),
                requires_human_review=llm_raw.get("requires_human_review", risk_level != "green"),
                confidence=float(llm_raw.get("confidence", 0.7)),
                source="ibm_granite",
            )
            final_result = merge_results(rule_result, llm_result)
            ai_provider_name = provider.provider_name
            record(
                3, "llm_classify",
                context[:300],
                f"severity={final_result.severity} conf={final_result.confidence:.2f}",
            )
        except Exception as exc:
            logger.warning("triage.llm_classify.failed", error=str(exc))
            record(3, "llm_classify", "", f"FAILED: {exc} — falling back to rule-based")

    # ── Step 4: Build output ───────────────────────────────────────────────────
    elapsed = int((time.monotonic() - start) * 1000)
    record(4, "build_output", "", f"total_ms={elapsed}")

    # Flatten symptoms for display
    symptoms_flat: list[str] = []
    if structured:
        symptoms_flat.extend(structured.get("primary", []))
        symptoms_flat.extend(structured.get("associated", []))
    if not symptoms_flat:
        # Fallback: split raw on commas/semicolons
        symptoms_flat = [s.strip() for s in symptoms_raw.replace(";", ",").split(",") if s.strip()][:6]

    # Build reasoning chain
    reasoning: list[str] = [final_result.rationale] if final_result.rationale else []
    if final_result.source == "hybrid":
        reasoning.append(f"Rule-based check: {rule_result.severity} (confidence {rule_result.confidence:.0%})")
        reasoning.append(f"AI classification: {final_result.severity} (confidence {final_result.confidence:.0%})")
        reasoning.append("Conservative merge: higher severity retained.")

    # Primary recommended action
    recommended_action = (
        final_result.recommendations[0]
        if final_result.recommendations
        else "Please consult a qualified healthcare professional."
    )

    return TriageOutput(
        risk_level=final_result.severity,
        symptoms=symptoms_flat,
        duration=structured.get("duration") if structured else None,
        warning_signs=final_result.warning_signs,
        recommended_action=recommended_action,
        recommendations=final_result.recommendations,
        reasoning=reasoning,
        requires_human_review=final_result.severity != "green",
        escalation_required=final_result.escalation_required,
        disclaimer=disclaimer,              # ALWAYS hard-coded, never LLM-generated
        confidence=final_result.confidence,
        source=final_result.source,
        ai_provider=ai_provider_name,
        symptoms_structured=structured,
        agent_trace=trace,
    )
