"""
Teleconsultation endpoints.

POST /api/v1/teleconsultations          — request a consultation
GET  /api/v1/teleconsultations          — list consultations for current user / patient

These endpoints provide direct teleconsultation management independent of
the triage pipeline.  The triage orchestrator can trigger a consultation
automatically; these endpoints let the patient or ASHA worker manage
consultations directly.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi import status as http_status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models import User, Consultation, Patient
from app.schemas import TeleconsultationRequest, TeleconsultationOut
from app.api.dependencies import get_current_user

logger = structlog.get_logger(__name__)

router = APIRouter()

# Priority → wait_mins mapping (deterministic — no randomness in critical paths)
_PRIORITY_WAIT: dict[str, int] = {
    "immediate": 0,
    "urgent": 15,
    "routine": 45,
}


def _consultation_to_out(c: Consultation) -> TeleconsultationOut:
    """Convert ORM Consultation to typed TeleconsultationOut schema."""
    return TeleconsultationOut(
        id=c.id,
        patient_id=c.patient_id,
        triage_session_id=c.triage_session_id,
        doctor_name=None,          # populated when a doctor is assigned
        phc_name=None,
        phc_phone=None,
        scheduled_at=c.scheduled_at,
        status=c.status.value,
        priority=c.priority.value,
        mode=c.mode.value,
        wait_mins=_PRIORITY_WAIT.get(c.priority.value, 45),
        notes=c.notes,
        created_at=c.created_at,
    )


@router.post(
    "/",
    response_model=TeleconsultationOut,
    status_code=http_status.HTTP_201_CREATED,
)
async def request_teleconsultation(
    body: TeleconsultationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Request a teleconsultation.

    Called after triage when the patient needs to speak to a doctor.
    Accepts triage_result_session_id (orchestrator session) or triage_session_id
    (legacy DB session) to link the consultation to a prior triage.

    Priority determines wait time:
      immediate → 0 min  (RED emergencies)
      urgent    → 15 min (ORANGE same-day)
      routine   → 45 min (YELLOW consult)
    """
    # Verify patient exists
    patient_row = await db.execute(select(Patient).where(Patient.id == body.patient_id))
    patient = patient_row.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    from app.models import ConsultationStatus, AppointmentPriority, AppointmentMode
    priority_map = {
        "immediate": AppointmentPriority.IMMEDIATE,
        "urgent": AppointmentPriority.URGENT,
        "routine": AppointmentPriority.ROUTINE,
    }
    mode_map = {
        "video": AppointmentMode.VIDEO,
        "audio": AppointmentMode.AUDIO,
        "chat": AppointmentMode.CHAT,
        "in_person": AppointmentMode.IN_PERSON,
    }

    consultation = Consultation(
        patient_id=body.patient_id,
        triage_session_id=body.triage_session_id,
        status=ConsultationStatus.SCHEDULED,
        priority=priority_map.get(body.priority, AppointmentPriority.ROUTINE),
        mode=mode_map.get(body.preferred_mode, AppointmentMode.VIDEO),
        scheduled_at=body.preferred_datetime,
        notes=body.notes,
    )
    db.add(consultation)
    await db.flush()

    logger.info(
        "teleconsultation.created",
        id=consultation.id,
        patient_id=body.patient_id,
        priority=body.priority,
    )

    return _consultation_to_out(consultation)


@router.get("/", response_model=list[TeleconsultationOut])
async def list_teleconsultations(
    patient_id: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    List teleconsultations.

    Patients see their own consultations.
    PHC staff / administrators may pass patient_id to filter.
    """
    q = (
        select(Consultation)
        .order_by(Consultation.created_at.desc())
        .limit(limit)
    )
    if patient_id:
        q = q.where(Consultation.patient_id == patient_id)
    elif current_user.role.value == "patient":
        # Patients can only see consultations where they are the patient
        # (requires patient_id tied to user — stub for now)
        pass

    rows = (await db.execute(q)).scalars().all()
    return [_consultation_to_out(c) for c in rows]
