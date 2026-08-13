"""
Agent 6: ASHA Assistant Agent

Responsibility: Answer ASHA worker queries about patients, protocols, and resources.
Provides contextual guidance grounded in the current patient's triage state.

Tools:
  - patient_summariser (condenses patient history)
  - protocol_retriever (government healthcare protocols)
  - ibm_granite_chat (conversational guidance)

Safety:
  - Responses are informational only — ASHA worker makes all clinical decisions
  - Never instructs ASHA to administer specific medicines
  - Always recommends escalation for RED/ORANGE cases
  - All conversations are audit-logged (not stored verbatim)
"""
from __future__ import annotations

from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    AshaAssistantInput, AshaAssistantOutput,
)
from app.ai.base import AIMessage

logger = structlog.get_logger(__name__)

_ASHA_SYSTEM = """\
You are an AI assistant supporting ASHA (Accredited Social Health Activist) workers
in rural Gujarat, India. You help with:
- Understanding patient triage results
- Reminders about health protocols
- Guidance on referral pathways
- Follow-up scheduling support

You provide informational guidance only. You do NOT make clinical decisions,
prescribe medicines, or diagnose conditions. Always recommend escalation to a
qualified healthcare professional for serious concerns.

Respond in the language the ASHA worker uses (Gujarati, Hindi, or English).
Keep responses concise and practical — ASHA workers have limited time."""

_QUICK_RESPONSES: dict[str, dict[str, str]] = {
    "red_protocol": {
        "en": "For RED risk cases: (1) Call 108 immediately. (2) Keep patient calm and still. "
              "(3) Do not give food or water. (4) Notify PHC supervisor. (5) Stay with patient.",
        "gu": "RED જોખમ માટે: (1) ૧૦૮ ડાયલ કરો. (2) દર્દીને શાંત રાખો. "
              "(3) ખાવા-પીવાનું ન આપો. (4) PHC ને જાણ કરો. (5) સાથે રહો.",
    },
    "followup_reminder": {
        "en": "Schedule a follow-up within the recommended timeframe and record the outcome in the register.",
        "gu": "ભલામણ કરેલ સમયમર્યાદા ની અંદર ફૉલો-અપ ગોઠવો અને નોંધ રાખો.",
    },
}


def _get_quick_response(query: str, locale: str) -> str | None:
    q_lower = query.lower()
    if any(w in q_lower for w in ["red", "emergency", "108", "urgent"]):
        return _QUICK_RESPONSES["red_protocol"].get(locale, _QUICK_RESPONSES["red_protocol"]["en"])
    if any(w in q_lower for w in ["follow", "reminder", "schedule"]):
        return _QUICK_RESPONSES["followup_reminder"].get(locale, _QUICK_RESPONSES["followup_reminder"]["en"])
    return None


class AshaAssistantAgent(BaseAgent):
    name = AgentName.ASHA_ASSISTANT
    description = "Answers ASHA worker queries with contextual patient guidance."
    tools = ["patient_summariser", "protocol_retriever", "ibm_granite_chat"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Responses are informational only — ASHA makes all clinical decisions.",
        "Never recommend specific medicine dosages.",
        "Always escalate RED/ORANGE to qualified clinician.",
        "Conversations are audit-logged but not stored verbatim.",
    ]

    async def _run(
        self,
        *,
        input_data: AshaAssistantInput,
        db=None,
    ) -> AshaAssistantOutput:

        query = input_data.query
        locale = input_data.locale
        context = input_data.context

        # ── Step 1: Check quick-response cache ────────────────────────────────
        quick = _get_quick_response(query, locale)
        if quick:
            self._record_step(1, "quick_response_match",
                              query[:100], f"cached response len={len(quick)}", 0.95)
            audit = self._make_audit(
                action=ActionType.ASHA_NOTIFIED,
                input_summary=f"query={query[:100]}",
                output_summary=f"quick_response, locale={locale}",
                reason="Matched cached protocol response",
                confidence=0.95,
                human_review_required=False,
                patient_id=input_data.patient_id,
                metadata={"asha_worker_id": input_data.asha_worker_id, "locale": locale},
            )
            return AshaAssistantOutput(
                response=quick,
                action_items=[],
                resources=[],
                requires_escalation=False,
                confidence=0.95,
                agent_steps=list(self._steps),
                audit_entry=audit,
            )

        # ── Step 2: Summarise patient context ─────────────────────────────────
        ctx_summary = ""
        if context:
            risk = context.get("risk_level", "unknown")
            symptoms = context.get("symptoms", [])
            chronic = context.get("chronic_conditions", [])
            ctx_summary = (
                f"Current patient: risk={risk}, symptoms={symptoms}, chronic={chronic}. "
                f"Session: {context.get('session_id', 'none')}"
            )
        self._record_step(2, "summarise_context", str(context)[:200],
                          ctx_summary[:200], 0.85)

        # ── Step 3: LLM response ───────────────────────────────────────────────
        response = (
            "I'm unable to process this query right now. "
            "Please contact your PHC supervisor for guidance."
        )
        action_items: list[str] = [
            "Check the patient's triage result carefully.",
            "Follow the standard escalation protocol.",
            "Contact the PHC supervisor if uncertain.",
        ]
        confidence = 0.5
        requires_escalation = False

        if self.provider is not None:
            try:
                lang_label = "Gujarati" if locale == "gu" else "Hindi" if locale == "hi" else "English"
                user_prompt = (
                    f"Context: {ctx_summary}\n\n"
                    f"ASHA Worker Question: {query}\n\n"
                    f"Please respond in {lang_label}.\n"
                    "Return a JSON object with keys: response (string), "
                    "action_items (list of 2-3 short strings), "
                    "requires_escalation (bool), confidence (0-1 float)."
                )

                messages = [
                    AIMessage(role="system", content=_ASHA_SYSTEM),
                    AIMessage(role="user", content=user_prompt),
                ]
                result = await self.provider.complete_json(messages, temperature=0.3)

                # Robust extraction — handle partial or string-only responses
                raw_response = result.get("response") or result.get("answer") or ""
                if not isinstance(raw_response, str):
                    raw_response = str(raw_response)

                raw_items = result.get("action_items", [])
                if isinstance(raw_items, list):
                    parsed_items = [str(i) for i in raw_items if i]
                else:
                    parsed_items = []

                if raw_response:
                    response = raw_response
                if parsed_items:
                    action_items = parsed_items

                requires_escalation = bool(result.get("requires_escalation", False))
                raw_conf = result.get("confidence", 0.75)
                confidence = float(raw_conf) if isinstance(raw_conf, (int, float)) else 0.75

                self._record_step(3, "llm_response",
                                  query[:100], f"response_len={len(response)}", confidence)
            except Exception as exc:
                logger.warning("asha_assistant.llm_failed", error=str(exc))
                self._record_step(3, "llm_failed", "FAILED", str(exc)[:200], 0.0)
        else:
            self._record_step(3, "no_provider", "no LLM provider", "using fallback", 0.0)

        audit = self._make_audit(
            action=ActionType.ASHA_NOTIFIED,
            input_summary=f"query={query[:100]}, patient={input_data.patient_id}",
            output_summary=f"response_len={len(response)}, escalate={requires_escalation}",
            reason=f"ASHA query answered via {'LLM' if self.provider else 'fallback'}",
            confidence=confidence,
            human_review_required=requires_escalation,
            patient_id=input_data.patient_id,
            metadata={"asha_worker_id": input_data.asha_worker_id},
        )

        return AshaAssistantOutput(
            response=response,
            action_items=action_items,
            resources=[
                {"title": "NHM Gujarat Protocols", "description": "National Health Mission guidelines"},
                {"title": "ASHA Module Training", "description": "Ministry of Health training materials"},
            ],
            requires_escalation=requires_escalation,
            confidence=confidence,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
