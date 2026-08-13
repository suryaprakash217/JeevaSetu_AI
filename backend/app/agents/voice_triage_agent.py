"""
Agent 1: Voice Triage Agent

Responsibility: Extract structured symptom information from raw voice/text input.
The output feeds directly into the Severity Agent.

Tools:
  - symptom_extractor (IBM Granite)
  - language_detector (heuristic)
  - age_sex_extractor (regex + LLM)

Safety:
  - Never interprets extracted symptoms as a diagnosis
  - Raw audio bytes are NEVER stored — only transcript text and duration
  - All output is marked as "preliminary extraction"
"""
from __future__ import annotations

import re
import time
from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, PatientContext,
    VoiceTriageInput, VoiceTriageOutput, AgentStep,
)
from app.ai.base import AIMessage
from app.ai.prompts import SYSTEM_TRIAGE, SYMPTOM_EXTRACTION_PROMPT

logger = structlog.get_logger(__name__)

_KNOWN_SYMPTOMS = [
    "fever", "cough", "headache", "chest pain", "breathlessness",
    "vomiting", "diarrhoea", "diarrhea", "weakness", "body ache",
    "rash", "dizziness", "abdominal pain", "nausea", "fatigue",
    "sore throat", "back pain", "joint pain", "swelling", "bleeding",
]

_DURATION_RE = re.compile(r"(\d+)\s*(day|week|hour|month|year)", re.IGNORECASE)
_AGE_RE = re.compile(r"\b(\d{1,3})\s*(?:year|yr|years|varsh|sal)\b", re.IGNORECASE)
_SEX_RE = re.compile(
    r"\b(male|female|man|woman|boy|girl|purush|stri|purus|mahila)\b",
    re.IGNORECASE,
)


def _detect_language(text: str) -> str:
    if re.search(r"[\u0A80-\u0AFF]", text):
        return "gu"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    return "en"


def _extract_fast(text: str) -> dict[str, Any]:
    """Regex-based fast extraction — offline, no LLM required."""
    symptoms = [s for s in _KNOWN_SYMPTOMS if s in text.lower()]

    duration_match = _DURATION_RE.search(text)
    duration = f"{duration_match.group(1)} {duration_match.group(2)}s" if duration_match else None

    age_match = _AGE_RE.search(text)
    age = int(age_match.group(1)) if age_match else None

    sex_match = _SEX_RE.search(text)
    sex_raw = sex_match.group(1).lower() if sex_match else None
    sex = "M" if sex_raw in ("male", "man", "boy", "purush", "purus") else (
          "F" if sex_raw in ("female", "woman", "girl", "stri", "mahila") else None)

    warning_signs = [s for s in [
        "chest pain", "breathlessness", "bleeding", "unconscious",
        "seizure", "stroke", "vomiting blood", "not breathing",
    ] if s in text.lower()]

    return {
        "primary": symptoms[:4],
        "associated": symptoms[4:7],
        "primary_raw": text,          # Full raw text used by SeverityAgent rule classifier
        "duration": duration,
        "severity_reported": None,
        "vital_concerns": [],
        "warning_signs": warning_signs,
        "history": [],
        "age": age,
        "sex": sex,
        "language_detected": _detect_language(text),
    }


class VoiceTriageAgent(BaseAgent):
    name = AgentName.VOICE_TRIAGE
    description = "Extracts structured symptom information from patient voice/text input."
    tools = ["symptom_extractor", "language_detector", "age_sex_extractor"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Never store raw audio bytes.",
        "Treat all extracted data as preliminary — not diagnostic.",
        "Truncate symptom text to 500 chars before LLM processing.",
    ]

    async def _run(
        self,
        *,
        input_data: VoiceTriageInput,
    ) -> VoiceTriageOutput:

        # ── Step 1: Fast regex extraction (offline) ────────────────────────────
        fast = _extract_fast(input_data.symptoms_raw)
        self._record_step(1, "fast_extract", input_data.symptoms_raw[:200],
                          f"symptoms={fast['primary']}, duration={fast['duration']}", 0.6)

        # ── Step 2: LLM extraction (IBM Granite) — enhances fast result ────────
        structured = fast.copy()
        confidence = 0.6
        ai_used = "regex"

        if self.provider is not None:
            try:
                truncated = input_data.symptoms_raw[:500]
                messages = [
                    AIMessage(role="system", content=SYSTEM_TRIAGE),
                    AIMessage(role="user", content=SYMPTOM_EXTRACTION_PROMPT.format(
                        locale=input_data.locale,
                        symptoms=truncated,
                    )),
                ]
                llm_result = await self.provider.complete_json(messages, temperature=0.1)
                # Merge: LLM result wins where it adds data
                for key in ["primary", "associated", "warning_signs", "vital_concerns", "history"]:
                    if llm_result.get(key):
                        structured[key] = llm_result[key]
                for key in ["duration", "severity_reported", "age", "sex", "language_detected"]:
                    if llm_result.get(key) is not None:
                        structured[key] = llm_result[key]
                confidence = 0.88
                ai_used = self.provider.provider_name
                self._record_step(2, "llm_extract", truncated[:200],
                                  f"llm_symptoms={structured['primary']}", confidence)
            except Exception as exc:
                logger.warning("voice_triage_agent.llm_failed", error=str(exc))
                self._record_step(2, "llm_extract", "FAILED", f"fallback to regex: {exc}", 0.0)

        # ── Step 3: Patient context enrichment ────────────────────────────────
        ctx = input_data.patient_context
        if ctx:
            if structured.get("age") is None and ctx.age:
                structured["age"] = ctx.age
            if structured.get("sex") is None and ctx.sex:
                structured["sex"] = ctx.sex
            if ctx.chronic_conditions:
                structured.setdefault("history", [])
                structured["history"] = list(set(structured["history"] + ctx.chronic_conditions))
        self._record_step(3, "context_enrich", "patient_context",
                          f"age={structured.get('age')}, chronic={structured.get('history')}", confidence)

        audit = self._make_audit(
            action=ActionType.TRIAGE_COMPLETE,
            input_summary=f"symptoms_raw={input_data.symptoms_raw[:200]}",
            output_summary=f"symptoms={structured['primary']}, risk_signs={structured['warning_signs']}",
            reason=f"Extracted {len(structured['primary'])} primary symptoms via {ai_used}",
            confidence=confidence,
            human_review_required=bool(structured.get("warning_signs")),
            patient_id=ctx.patient_id if ctx else None,
            risk_level=None,
            metadata={"ai_provider": ai_used, "locale": input_data.locale},
        )

        all_symptoms = list(dict.fromkeys(structured.get("primary", []) + structured.get("associated", [])))
        return VoiceTriageOutput(
            symptoms=all_symptoms,
            duration=structured.get("duration"),
            severity_reported=structured.get("severity_reported"),
            warning_signs=structured.get("warning_signs", []),
            vital_concerns=structured.get("vital_concerns", []),
            age_extracted=structured.get("age"),
            sex_extracted=structured.get("sex"),
            language_detected=structured.get("language_detected", input_data.locale),
            structured=structured,
            confidence=confidence,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
