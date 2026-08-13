"""
Agent 2: Severity Classification Agent

Responsibility: Assign a 4-level risk category based on structured symptoms.
Uses rule-based classifier as a safety floor, optionally enhanced by IBM Granite.

Risk levels:
  GREEN  — routine self-care
  YELLOW — consult healthcare worker within 24-48h
  ORANGE — same-day medical evaluation
  RED    — emergency — call 108 immediately

Tools:
  - rule_based_classifier (offline, always runs)
  - llm_classifier (IBM Granite, optional — skipped if rule gives confident RED)
  - conservative_merge (higher severity always wins)

Safety:
  - Rule-based floor means AI can only INCREASE severity, never decrease it below
    what the rule engine found
  - requires_human_review is ALWAYS True for yellow/orange/red
  - disclaimer is hard-coded — LLM cannot override it
"""
from __future__ import annotations

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel, RoutingDecision,
    SeverityInput, SeverityOutput,
    get_disclaimer,
)
from app.ai.base import AIMessage
from app.ai.prompts import SYSTEM_TRIAGE, TRIAGE_CLASSIFICATION_PROMPT
from app.risk.classifier import classify_risk_rule_based, merge_results
from app.risk.severity import SeverityResult

logger = structlog.get_logger(__name__)


def _routing_for(risk: RiskLevel) -> RoutingDecision:
    return {
        RiskLevel.GREEN:  RoutingDecision.ROUTINE,
        RiskLevel.YELLOW: RoutingDecision.CONSULT,
        RiskLevel.ORANGE: RoutingDecision.URGENT,
        RiskLevel.RED:    RoutingDecision.EMERGENCY,
    }[risk]


class SeverityAgent(BaseAgent):
    name = AgentName.SEVERITY
    description = "Classifies symptom severity into 4 risk levels and decides routing."
    tools = ["rule_based_classifier", "llm_classifier", "conservative_merge"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Rule-based result is the safety floor — LLM cannot produce lower severity.",
        "requires_human_review is True for yellow, orange, red — non-negotiable.",
        "escalation_required is True only for RED.",
        "Routing decision GREEN→ROUTINE, YELLOW→CONSULT, ORANGE→URGENT, RED→EMERGENCY.",
    ]

    async def _run(
        self,
        *,
        input_data: SeverityInput,
    ) -> SeverityOutput:

        triage = input_data.triage_output
        ctx = input_data.patient_context
        locale = ctx.language if ctx else "en"
        disclaimer = get_disclaimer(locale)

        # ── Step 1: Rule-based safety floor (always runs, offline) ────────────
        rule_result = classify_risk_rule_based(
            triage.structured.get("primary_raw", " ".join(triage.symptoms)),
            triage.structured,
        )
        self._record_step(
            1, "rule_based_classify",
            f"symptoms={triage.symptoms}",
            f"severity={rule_result.severity} conf={rule_result.confidence:.2f}",
            rule_result.confidence,
        )

        final_result = rule_result
        ai_used = "rule_based"

        # ── Step 2: LLM classification (skip if rule already gives high-conf RED) ─
        skip_llm = (rule_result.severity == "red" and rule_result.confidence >= 0.90)
        if self.provider is not None and not skip_llm:
            try:
                context_str = str(triage.structured)
                messages = [
                    AIMessage(role="system", content=SYSTEM_TRIAGE),
                    AIMessage(role="user", content=TRIAGE_CLASSIFICATION_PROMPT.format(
                        symptoms_context=context_str,
                    )),
                ]
                llm_raw = await self.provider.complete_json(messages, temperature=0.2)

                # Sanitise the LLM risk_level — only accept valid values
                _VALID_LEVELS = {"green", "yellow", "orange", "red"}
                raw_level = (
                    llm_raw.get("risk_level") or llm_raw.get("severity", "yellow")
                ).lower().strip()
                llm_level = raw_level if raw_level in _VALID_LEVELS else "yellow"

                # Handle reasoning as list or string
                raw_reasoning = llm_raw.get("reasoning", [])
                if isinstance(raw_reasoning, list):
                    rationale = " | ".join(str(r) for r in raw_reasoning)
                else:
                    rationale = str(raw_reasoning)
                rationale = rationale or llm_raw.get("rationale", "")

                llm_result = SeverityResult(
                    severity=llm_level,
                    rationale=rationale,
                    recommendations=llm_raw.get("recommendations", [])
                        if isinstance(llm_raw.get("recommendations"), list) else [],
                    warning_signs=llm_raw.get("warning_signs", [])
                        if isinstance(llm_raw.get("warning_signs"), list) else [],
                    escalation_required=bool(llm_raw.get("escalation_required", False)),
                    requires_human_review=bool(
                        llm_raw.get("requires_human_review", llm_level != "green")
                    ),
                    confidence=float(llm_raw.get("confidence", 0.7)),
                    source="ibm_granite",
                )
                final_result = merge_results(rule_result, llm_result)
                ai_used = self.provider.provider_name
                self._record_step(
                    2, "llm_classify",
                    context_str[:200],
                    f"severity={final_result.severity} conf={final_result.confidence:.2f}",
                    final_result.confidence,
                )
            except Exception as exc:
                logger.warning("severity_agent.llm_failed", error=str(exc))
                self._record_step(2, "llm_classify", "FAILED", f"fallback to rule_based: {exc}", 0.0)
        else:
            reason_skip = "rule=red@90%+ — LLM skipped for safety" if skip_llm else "no LLM provider"
            self._record_step(2, "llm_classify", "skipped", reason_skip, 0.0)

        # ── Step 3: Build reasoning chain ─────────────────────────────────────
        reasoning = []
        reasoning.append(f"Risk classification: {final_result.severity}")
        if final_result.rationale:
            reasoning.append(final_result.rationale)
        if final_result.source == "hybrid":
            reasoning.append(
                f"Rule-based floor: {rule_result.severity} "
                f"(confidence {rule_result.confidence:.0%})"
            )
            reasoning.append(
                f"AI classification: {final_result.severity} "
                f"(confidence {final_result.confidence:.0%})"
            )
            reasoning.append("Conservative merge applied — higher severity retained.")
        if final_result.warning_signs:
            reasoning.append(f"Warning signs identified: {', '.join(final_result.warning_signs)}")
        if ctx and ctx.chronic_conditions:
            reasoning.append(
                f"Patient has chronic conditions: {', '.join(ctx.chronic_conditions)} — "
                "elevated baseline risk applied."
            )
        self._record_step(
            3, "build_reasoning",
            f"severity={final_result.severity}",
            f"reasoning_steps={len(reasoning)}",
            final_result.confidence,
        )

        risk_level = RiskLevel(final_result.severity)
        routing = _routing_for(risk_level)
        requires_review = risk_level != RiskLevel.GREEN

        # Recommended action — headline single step
        recommended_action = (
            final_result.recommendations[0]
            if final_result.recommendations
            else "Please consult a qualified healthcare professional."
        )

        audit = self._make_audit(
            action=ActionType.SEVERITY_CLASSIFIED,
            input_summary=f"symptoms={triage.symptoms[:5]}",
            output_summary=f"risk={risk_level.value}, routing={routing.value}",
            reason=" | ".join(reasoning[:2]),
            confidence=final_result.confidence,
            human_review_required=requires_review,
            patient_id=ctx.patient_id if ctx else None,
            session_id=input_data.session_id,
            risk_level=risk_level.value,
            metadata={"ai_provider": ai_used, "routing": routing.value},
        )

        return SeverityOutput(
            risk_level=risk_level,
            recommended_action=recommended_action,
            recommendations=final_result.recommendations,
            reasoning=reasoning,
            warning_signs=final_result.warning_signs,
            requires_human_review=requires_review,
            escalation_required=final_result.escalation_required,
            routing_decision=routing,
            disclaimer=disclaimer,       # ALWAYS hard-coded
            confidence=final_result.confidence,
            source=final_result.source,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
