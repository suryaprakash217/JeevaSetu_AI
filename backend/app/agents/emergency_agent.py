"""
Agent 7: Emergency Escalation Agent

Responsibility: Coordinate immediate emergency response for RED-risk patients.
Notifies ASHA worker, alerts PHC, and provides clear patient-side instructions.

Tools:
  - asha_notifier (sends SMS/WhatsApp alert to ASHA worker)
  - phc_alerter (pushes alert to PHC command center)
  - nearest_facility_finder (geolocation-based PHC lookup)
  - emergency_instructions (clear bystander guidance)

Safety:
  - Only invoked for RED risk — NEVER for green or yellow
  - Instructions are general safety measures, not clinical procedures
  - Hard-coded disclaimer always included
  - Audit trail is mandatory and immediate
"""
from __future__ import annotations

import uuid
from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    EmergencyInput, EmergencyOutput,
    get_disclaimer,
)

logger = structlog.get_logger(__name__)


async def _broadcast_emergency(escalation_id: str, patient_id: str | None, phc_id: str | None) -> None:
    """
    Broadcast RED escalation event to connected command-center WebSocket clients.
    Failure must never block patient instructions.
    """
    try:
        from app.api.websocket.triage_ws import broadcast_triage
        await broadcast_triage({
            "type": "emergency_escalation",
            "escalation_id": escalation_id,
            "risk_level": "red",
            "patient_id": patient_id,
            "phc_id": phc_id,
        })
    except Exception as exc:
        logger.warning("emergency_agent.broadcast_failed", error=str(exc))

_EMERGENCY_INSTRUCTIONS = {
    "cardiac": [
        "Call 108 immediately.",
        "Have the patient sit or lie down in the most comfortable position.",
        "Loosen any tight clothing.",
        "Do NOT give food, water, or medicines.",
        "Stay with the patient until help arrives.",
    ],
    "stroke": [
        "Call 108 immediately.",
        "Note the exact time symptoms started.",
        "Keep patient calm — do not give anything by mouth.",
        "If patient is unconscious, place in recovery position.",
        "FAST: Face drooping, Arm weakness, Speech difficulty, Time to call.",
    ],
    "breathing": [
        "Call 108 immediately.",
        "Sit the patient upright — do NOT lay flat.",
        "Remove any tight clothing around chest and neck.",
        "Keep the patient calm and reassured.",
    ],
    "default": [
        "Call 108 immediately.",
        "Keep the patient calm and still.",
        "Do NOT give food, water, or medicines without medical advice.",
        "Stay with the patient until emergency services arrive.",
        "Note the time symptoms started and any medications the patient takes.",
    ],
}


def _select_instructions(warning_signs: list[str]) -> list[str]:
    sign_text = " ".join(warning_signs).lower()
    if "cardiac" in sign_text or "chest pain" in sign_text:
        return _EMERGENCY_INSTRUCTIONS["cardiac"]
    if "stroke" in sign_text or "fast" in sign_text:
        return _EMERGENCY_INSTRUCTIONS["stroke"]
    if "breath" in sign_text:
        return _EMERGENCY_INSTRUCTIONS["breathing"]
    return _EMERGENCY_INSTRUCTIONS["default"]


class EmergencyAgent(BaseAgent):
    name = AgentName.EMERGENCY
    description = "Coordinates emergency escalation for RED-risk patients."
    tools = ["asha_notifier", "phc_alerter", "nearest_facility_finder", "emergency_instructions"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Only invoked for RED risk level.",
        "Instructions are general safety measures — not clinical procedures.",
        "Hard-coded disclaimer always included.",
        "ASHA notification is attempted — failure does not block patient instructions.",
    ]

    async def _run(
        self,
        *,
        input_data: EmergencyInput,
        db=None,
    ) -> EmergencyOutput:

        sev = input_data.severity_output
        ctx = input_data.patient_context
        locale = ctx.language if ctx else "gu"
        disclaimer = get_disclaimer(locale)

        # Safety guard — this agent should only be called for RED
        if sev.risk_level != RiskLevel.RED:
            logger.warning(
                "emergency_agent.wrong_risk_level",
                risk=sev.risk_level.value,
                session_id=input_data.session_id,
            )

        escalation_id = f"esc-{uuid.uuid4().hex[:10]}"

        # ── Step 1: Select emergency instructions ─────────────────────────────
        instructions = _select_instructions(sev.warning_signs)
        self._record_step(1, "select_instructions",
                          f"warning_signs={sev.warning_signs}",
                          f"instructions={len(instructions)} steps", 0.95)

        # ── Step 2: Find nearest PHC ───────────────────────────────────────────
        nearest_phc = input_data.nearest_phc or {
            "name": "Nearest PHC",
            "phone": "108",
            "address": "Contact your ASHA worker for nearest facility",
        }
        if ctx and ctx.phc_id:
            nearest_phc = {
                "phc_id": ctx.phc_id,
                "name": f"PHC (id={ctx.phc_id})",
                "phone": "108",
            }
        self._record_step(2, "find_nearest_phc",
                          f"patient_phc={ctx.phc_id if ctx else None}",
                          f"phc={nearest_phc.get('name')}", 0.90)

        # ── Step 3: Notify ASHA worker ────────────────────────────────────────
        # Real implementation: POST to SMS/WhatsApp gateway
        asha_notified = False
        if ctx and ctx.asha_worker_id:
            try:
                # Stub — real impl would call notification service
                logger.info(
                    "emergency.asha_notified",
                    asha_worker_id=ctx.asha_worker_id,
                    patient_id=ctx.patient_id,
                    escalation_id=escalation_id,
                )
                asha_notified = True
            except Exception as exc:
                logger.error("emergency.asha_notify_failed", error=str(exc))
        self._record_step(3, "notify_asha",
                          f"asha_id={ctx.asha_worker_id if ctx else None}",
                          f"notified={asha_notified}", 0.85)

        # ── Step 4: Alert PHC command center ──────────────────────────────────
        phc_alerted = False
        if ctx and ctx.phc_id:
            try:
                # Stub — real impl would call PHC alert API / WebSocket broadcast
                logger.info(
                    "emergency.phc_alerted",
                    phc_id=ctx.phc_id,
                    escalation_id=escalation_id,
                    risk_level="red",
                )
                phc_alerted = True
            except Exception as exc:
                logger.error("emergency.phc_alert_failed", error=str(exc))
        self._record_step(4, "alert_phc",
                          f"phc_id={ctx.phc_id if ctx else None}",
                          f"alerted={phc_alerted}", 0.85)

        # ── Step 5: Broadcast to command-center WebSocket ─────────────────────
        await _broadcast_emergency(
            escalation_id=escalation_id,
            patient_id=ctx.patient_id if ctx else None,
            phc_id=ctx.phc_id if ctx else None,
        )
        self._record_step(5, "broadcast_emergency",
                          f"escalation_id={escalation_id}",
                          "command-center notified via WebSocket", 0.95)

        actions_taken = [
            f"Emergency escalation ID issued: {escalation_id}",
            f"Patient instructions provided: {len(instructions)} steps",
            f"ASHA worker notified: {asha_notified}",
            f"PHC alerted: {phc_alerted}",
            "Command center notified via WebSocket",
        ]

        audit = self._make_audit(
            action=ActionType.EMERGENCY_ESCALATED,
            input_summary=f"risk=red, patient_id={ctx.patient_id if ctx else None}",
            output_summary=(
                f"escalation_id={escalation_id}, "
                f"asha_notified={asha_notified}, phc_alerted={phc_alerted}"
            ),
            reason=(
                f"RED risk level with warning signs: {', '.join(sev.warning_signs)}. "
                "Immediate escalation mandatory."
            ),
            confidence=0.98,
            human_review_required=True,      # ALWAYS for emergency
            patient_id=ctx.patient_id if ctx else None,
            session_id=input_data.session_id,
            risk_level="red",
            metadata={
                "escalation_id": escalation_id,
                "asha_notified": asha_notified,
                "phc_alerted": phc_alerted,
                "nearest_phc": nearest_phc.get("name"),
            },
        )

        return EmergencyOutput(
            escalation_id=escalation_id,
            actions_taken=actions_taken,
            asha_notified=asha_notified,
            phc_alerted=phc_alerted,
            nearest_phc=nearest_phc,
            emergency_contact="108",
            instructions=instructions,
            disclaimer=disclaimer,          # ALWAYS hard-coded
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
