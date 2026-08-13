"""
Follow-up task endpoints.

POST /api/v1/followups                        — create a follow-up reminder
GET  /api/v1/patients/{patient_id}/followups  — list follow-ups for a patient

Follow-up reminders are created automatically by the FollowupAgent
in the triage pipeline, or can be created manually by an ASHA worker.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi import status as http_status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models import User, FollowupReminder, Patient, FollowupStatus
from app.schemas import FollowUpTask, FollowUpTaskOut
from app.api.dependencies import get_current_user

logger = structlog.get_logger(__name__)

router = APIRouter()


def _reminder_to_out(r: FollowupReminder, triage_session_id: Optional[str] = None) -> FollowUpTaskOut:
    """Convert ORM FollowupReminder to typed FollowUpTaskOut schema."""
    return FollowUpTaskOut(
        id=r.id,
        patient_id=r.patient_id,
        triage_session_id=triage_session_id,
        due_date=r.due_date,
        channel=r.channel,
        urgency="routine",   # FollowupReminder has no urgency field; default for now
        status=r.status.value,
        message_en=r.message_en or "",
        message_gu=r.message_gu or "",
        condition=r.condition,
        created_at=r.created_at,
    )


@router.post(
    "/",
    response_model=FollowUpTaskOut,
    status_code=http_status.HTTP_201_CREATED,
)
async def create_followup(
    body: FollowUpTask,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Create a patient follow-up reminder.

    Can be called by an ASHA worker to manually schedule a follow-up,
    or triggered automatically by the triage pipeline.

    Messages must NOT contain medicine names or dosages (safety constraint).
    ASHA worker reviews all messages before delivery in production.
    """
    # Verify patient exists
    patient_row = await db.execute(select(Patient).where(Patient.id == body.patient_id))
    patient = patient_row.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    # Safety check — messages must not contain medicine names or dosages
    banned = ["mg", "ml", "tablet", "capsule", "dose", "dosage", "inject",
              "prescription", "prescribed"]
    for field_val in (body.message_en.lower(), body.message_gu.lower()):
        for word in banned:
            if word in field_val:
                raise HTTPException(
                    status_code=400,
                    detail=f"Follow-up messages must not contain clinical instructions "
                           f"(found: '{word}'). ASHA worker must review before delivery.",
                )

    reminder = FollowupReminder(
        patient_id=body.patient_id,
        due_date=body.due_date,
        channel=body.channel,
        status=FollowupStatus.PENDING,
        message_en=body.message_en,
        message_gu=body.message_gu,
        condition=body.condition,
    )
    db.add(reminder)
    await db.flush()

    logger.info(
        "followup.created",
        id=reminder.id,
        patient_id=body.patient_id,
        channel=body.channel,
        urgency=body.urgency,
    )

    return _reminder_to_out(reminder, body.triage_session_id)


@router.get(
    "/patients/{patient_id}/followups",
    response_model=list[FollowUpTaskOut],
)
async def list_patient_followups(
    patient_id: str,
    status: Optional[str] = Query(None, description="pending | sent | acknowledged | failed"),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    List all follow-up reminders for a patient.

    Filterable by status. Returns newest first.
    """
    q = (
        select(FollowupReminder)
        .where(FollowupReminder.patient_id == patient_id)
        .order_by(FollowupReminder.due_date.asc())
        .limit(limit)
    )
    if status:
        try:
            q = q.where(FollowupReminder.status == FollowupStatus(status))
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid status '{status}'")

    rows = (await db.execute(q)).scalars().all()
    return [_reminder_to_out(r) for r in rows]
