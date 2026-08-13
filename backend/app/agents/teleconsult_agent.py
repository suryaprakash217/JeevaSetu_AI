"""
Agent 3: Teleconsultation Agent

Responsibility: Schedule a teleconsultation based on risk level and availability.
Determines priority, mode (video/audio/chat), and wait time.
Generates AI-assisted clinician summary (safe — no diagnosis).

Tools:
  - availability_checker (PHC doctor availability)
  - slot_allocator (assigns consultation slot)
  - priority_queue (urgent/immediate slots for RED/ORANGE)
  - clinical_summariser (pre-consultation patient brief for clinician)

Safety:
  - Never replaces clinical judgment — only facilitates connection
  - RED cases always get immediate/priority queue, never routine
  - Clinical summary contains NO diagnosis, NO medication recommendation
  - All bookings are advisory until confirmed by a clinician
  - Clinician retains full medical decision-making responsibility
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta
from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    TeleconsultInput, TeleconsultOutput,
)
from app.teleconsult.appointment_service import (
    get_available_doctors, schedule_appointment, _risk_to_priority,
    _WAIT_MINUTES,
)

logger = structlog.get_logger(__name__)

_PRIORITY_NOTES = {
    "immediate": (
        "EMERGENCY: Doctor is joining immediately. "
        "Do NOT wait for the scheduled time — have patient in a safe position."
    ),
    "urgent": "Priority consultation — doctor will join within 15 minutes.",
    "routine": "Routine consultation slot allocated.",
    "elective": "Elective consultation — please confirm your appointment time.",
}


class TeleconsultAgent(BaseAgent):
    name = AgentName.TELECONSULT
    description = (
        "Schedules teleconsultation based on risk level and doctor availability. "
        "Generates a safe AI-assisted clinician summary."
    )
    tools = ["availability_checker", "slot_allocator", "priority_queue", "clinical_summariser"]
    safety_constraints = BaseAgent.safety_constraints + [
        "RED cases must never receive routine priority.",
        "Teleconsultation supplements — never replaces — clinical evaluation.",
        "Clinical summary contains NO diagnosis and NO medication recommendation.",
        "Clinician retains full medical decision-making responsibility.",
    ]

    async def _run(
        self,
        *,
        input_data: TeleconsultInput,
        db=None,
    ) -> TeleconsultOutput:

        sev = input_data.severity_output
        ctx = input_data.patient_context
        risk = sev.risk_level
        phc_id = ctx.phc_id if ctx else "phc-1"

        # ── Step 1: Determine priority (hard rule — not AI-decided) ──────────
        priority = _risk_to_priority(risk.value)
        wait_mins = _WAIT_MINUTES[priority]
        self._record_step(1, "determine_priority",
                          f"risk={risk.value}", f"priority={priority}, wait={wait_mins}m", 0.95)

        # ── Step 2: Find available doctor ────────────────────────────────────
        doctors = await get_available_doctors(phc_id, db)
        doctor = doctors[0] if doctors else None
        self._record_step(2, "check_availability",
                          f"phc_id={phc_id}",
                          f"doctors_available={len(doctors)}, selected={doctor['name'] if doctor else 'none'}",
                          0.85)

        # ── Step 3: Allocate slot & build appointment ─────────────────────────
        now = datetime.now(timezone.utc)
        scheduled_at = (now + timedelta(minutes=wait_mins)).isoformat()
        consult_id = f"tc-{uuid.uuid4().hex[:8]}"
        mode = "video" if risk == RiskLevel.RED else input_data.preferred_mode

        self._record_step(3, "allocate_slot",
                          f"doctor={doctor['name'] if doctor else 'none'}",
                          f"consult_id={consult_id}, at={scheduled_at}", 0.90)

        notes = _PRIORITY_NOTES.get(priority, "Consultation slot allocated.")

        audit = self._make_audit(
            action=ActionType.CONSULTATION_SCHEDULED,
            input_summary=f"risk={risk.value}, patient_id={ctx.patient_id if ctx else None}",
            output_summary=f"consult_id={consult_id}, priority={priority}, wait={wait_mins}m",
            reason=f"Risk level {risk.value} → priority={priority}",
            confidence=0.90,
            human_review_required=risk in (RiskLevel.RED, RiskLevel.ORANGE),
            patient_id=ctx.patient_id if ctx else None,
            session_id=input_data.session_id,
            risk_level=risk.value,
            metadata={
                "doctor": doctor["name"] if doctor else None,
                "mode": mode,
                "priority": priority,
            },
        )

        return TeleconsultOutput(
            consult_id=consult_id,
            doctor_name=doctor["name"] if doctor else None,
            scheduled_at=scheduled_at,
            mode=mode,
            priority=priority,
            wait_mins=wait_mins,
            phc_name=doctor.get("phc_name") if doctor else None,
            phc_phone=doctor.get("phone") if doctor else None,
            notes=notes,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
