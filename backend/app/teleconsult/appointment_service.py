"""
Appointment Service
====================
Manages the full teleconsultation lifecycle:

  1. Request appointment (post-triage)
  2. Check doctor availability
  3. Allocate slot & assign priority
  4. Place patient in queue
  5. Advance queue (call next)
  6. Complete / cancel appointment

Priority rules (hard-coded — never AI-decided):
  RED    → IMMEDIATE  (0 min, jumped to front of queue)
  ORANGE → URGENT     (≤15 min, position 1 or 2)
  YELLOW → ROUTINE    (≤45 min, normal queue)
  GREEN  → ELECTIVE   (scheduled slot)

All queue re-ordering is deterministic: immediate > urgent > routine > elective,
then FIFO within the same priority tier.
"""
from __future__ import annotations

import math
import uuid
from datetime import datetime, timezone, timedelta
from typing import Any

import structlog

logger = structlog.get_logger(__name__)

# ── Mock doctor pool (used when DB is None) ────────────────────────────────────
_MOCK_DOCTORS: list[dict[str, Any]] = [
    {"id": "doc-1", "name": "Dr. Mihir Shah",   "phc_id": "phc-vagad",      "phc_name": "PHC Vagad",       "phone": "+912626220101", "available": True},
    {"id": "doc-2", "name": "Dr. Priya Patel",  "phc_id": "phc-rajpipla",   "phc_name": "PHC Rajpipla",    "phone": "+912626220107", "available": True},
    {"id": "doc-3", "name": "Dr. Amit Desai",   "phc_id": "phc-limkheda",   "phc_name": "PHC Limkheda",    "phone": "+912626220109", "available": True},
    {"id": "doc-4", "name": "Dr. Rekha Joshi",  "phc_id": "phc-nizar",      "phc_name": "PHC Nizar",       "phone": "+912626220103", "available": False},
    {"id": "doc-5", "name": "Dr. Suresh Patel", "phc_id": "phc-songadh",    "phc_name": "PHC Songadh",     "phone": "+912626220115", "available": True},
]

# In-memory queues (mock, keyed by doctor_id → list of appointment dicts)
_MOCK_QUEUES: dict[str, list[dict]] = {}

_PRIORITY_ORDER = {"immediate": 0, "urgent": 1, "routine": 2, "elective": 3}
_WAIT_MINUTES = {"immediate": 0, "urgent": 15, "routine": 45, "elective": 120}
_SLOT_DURATION = 15  # default minutes per appointment


def _risk_to_priority(risk_level: str) -> str:
    return {
        "red":    "immediate",
        "orange": "urgent",
        "yellow": "routine",
        "green":  "elective",
    }.get(risk_level.lower(), "routine")


def _risk_to_mode(risk_level: str, preferred: str) -> str:
    """Force video for red emergencies; respect preference otherwise."""
    return "video" if risk_level.lower() == "red" else preferred


async def get_available_doctors(
    phc_id: str | None,
    db=None,
) -> list[dict[str, Any]]:
    """Return doctors that are currently available. DB → mock fallback."""
    if db is None:
        docs = [d for d in _MOCK_DOCTORS if d["available"]]
        if phc_id:
            preferred = [d for d in docs if d["phc_id"] == phc_id]
            return preferred if preferred else docs
        return docs

    try:
        from sqlalchemy import select
        from app.models import PHCStaffProfile, User, PHC
        q = (
            select(PHCStaffProfile, User, PHC)
            .join(User, PHCStaffProfile.user_id == User.id)
            .outerjoin(PHC, PHCStaffProfile.phc_id == PHC.id)
            .where(PHCStaffProfile.is_available == True)  # noqa: E712
        )
        if phc_id:
            q = q.where(PHCStaffProfile.phc_id == phc_id)
        rows = (await db.execute(q)).all()
        if not rows:
            return await get_available_doctors(phc_id, db=None)
        return [
            {
                "id": row.PHCStaffProfile.id,
                "name": row.User.full_name,
                "phc_id": row.PHCStaffProfile.phc_id,
                "phc_name": row.PHC.name if row.PHC else "Unknown PHC",
                "phone": row.PHC.phone if row.PHC else "108",
                "available": row.PHCStaffProfile.is_available,
            }
            for row in rows
        ]
    except Exception as exc:
        logger.warning("appointment_service.db_doctor_lookup_failed", error=str(exc))
        return await get_available_doctors(phc_id, db=None)


def _insert_sorted(queue: list[dict], entry: dict) -> list[dict]:
    """Insert entry into queue maintaining priority order, FIFO within tier."""
    p = _PRIORITY_ORDER.get(entry["priority"], 2)
    pos = len(queue)
    for i, item in enumerate(queue):
        ip = _PRIORITY_ORDER.get(item["priority"], 2)
        if p < ip:
            pos = i
            break
    queue.insert(pos, entry)
    # Renumber positions
    for i, item in enumerate(queue):
        item["queue_position"] = i + 1
        item["estimated_wait_minutes"] = i * _SLOT_DURATION
    return queue


def _queue_for(doctor_id: str) -> list[dict]:
    if doctor_id not in _MOCK_QUEUES:
        _MOCK_QUEUES[doctor_id] = []
    return _MOCK_QUEUES[doctor_id]


async def schedule_appointment(
    *,
    patient_id: str,
    triage_session_id: str | None,
    phc_id: str,
    risk_level: str,
    preferred_mode: str,
    preferred_datetime: datetime | None,
    patient_notes: str | None,
    db=None,
) -> dict[str, Any]:
    """
    Core scheduling logic:
      1. Resolve priority from risk level
      2. Find available doctor
      3. Compute scheduled_at = now + wait_minutes
      4. Insert into priority queue
      5. Persist to DB (or return mock)
    Returns a flat appointment dict.
    """
    now = datetime.now(timezone.utc)
    priority = _risk_to_priority(risk_level)
    mode = _risk_to_mode(risk_level, preferred_mode)
    wait_mins = _WAIT_MINUTES[priority]

    # Scheduled time: prefer patient's request if it's in the future, else compute
    if preferred_datetime and preferred_datetime > now and priority in ("routine", "elective"):
        scheduled_at = preferred_datetime
        wait_mins = int((preferred_datetime - now).total_seconds() // 60)
    else:
        scheduled_at = now + timedelta(minutes=wait_mins)

    doctors = await get_available_doctors(phc_id, db)
    doctor = doctors[0] if doctors else None

    appt_id = f"appt-{uuid.uuid4().hex[:10]}"

    # Determine queue position
    queue = _queue_for(doctor["id"] if doctor else "unassigned")
    queue_entry = {
        "consultation_id": appt_id,
        "patient_id": patient_id,
        "priority": priority,
        "status": "waiting",
        "queue_position": len(queue) + 1,
        "estimated_wait_minutes": wait_mins,
        "created_at": now.isoformat(),
    }
    _insert_sorted(queue, queue_entry)
    queue_pos = queue_entry["queue_position"]
    wait_mins = queue_entry["estimated_wait_minutes"]

    result: dict[str, Any] = {
        "id": appt_id,
        "patient_id": patient_id,
        "triage_session_id": triage_session_id,
        "doctor_id": doctor["id"] if doctor else None,
        "doctor_name": doctor["name"] if doctor else None,
        "phc_id": phc_id,
        "phc_name": doctor["phc_name"] if doctor else "Unknown PHC",
        "scheduled_at": scheduled_at.isoformat(),
        "status": "scheduled",
        "priority": priority,
        "mode": mode,
        "wait_mins": wait_mins,
        "queue_position": queue_pos,
        "notes": patient_notes,
        "followup_date": None,
        "created_at": now.isoformat(),
    }

    if db is not None:
        try:
            from app.models import (
                Consultation, ConsultationQueue,
                AppointmentPriority, AppointmentMode, ConsultationStatus, QueueStatus,
            )
            consult = Consultation(
                id=appt_id,
                patient_id=patient_id,
                triage_session_id=triage_session_id,
                doctor_id=doctor["id"] if doctor else None,
                scheduled_at=scheduled_at,
                status=ConsultationStatus.SCHEDULED,
                priority=AppointmentPriority(priority),
                mode=AppointmentMode(mode),
                notes=patient_notes,
            )
            db.add(consult)
            await db.flush()

            q_entry = ConsultationQueue(
                consultation_id=appt_id,
                doctor_id=doctor["id"] if doctor else "unassigned",
                patient_id=patient_id,
                phc_id=phc_id,
                queue_date=scheduled_at,
                queue_position=queue_pos,
                priority=AppointmentPriority(priority),
                status=QueueStatus.WAITING,
                estimated_wait_minutes=wait_mins,
            )
            db.add(q_entry)
            await db.flush()
        except Exception as exc:
            logger.warning("appointment_service.db_persist_failed", error=str(exc))

    return result


async def get_queue(doctor_id: str, db=None) -> list[dict[str, Any]]:
    """Return the current ordered queue for a doctor."""
    if db is None:
        return _queue_for(doctor_id)
    try:
        from sqlalchemy import select, and_
        from app.models import ConsultationQueue, QueueStatus
        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        tomorrow = today + timedelta(days=1)
        q = (
            select(ConsultationQueue)
            .where(and_(
                ConsultationQueue.doctor_id == doctor_id,
                ConsultationQueue.queue_date >= today,
                ConsultationQueue.queue_date < tomorrow,
                ConsultationQueue.status == QueueStatus.WAITING,
            ))
            .order_by(ConsultationQueue.queue_position)
        )
        rows = (await db.execute(q)).scalars().all()
        return [
            {
                "id": r.id,
                "consultation_id": r.consultation_id,
                "patient_id": r.patient_id,
                "priority": r.priority.value,
                "status": r.status.value,
                "queue_position": r.queue_position,
                "estimated_wait_minutes": r.estimated_wait_minutes,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    except Exception as exc:
        logger.warning("appointment_service.queue_fetch_failed", error=str(exc))
        return _queue_for(doctor_id)


async def advance_queue(doctor_id: str, db=None) -> dict[str, Any] | None:
    """Mark the current head of queue as IN_CONSULT and return it."""
    queue = await get_queue(doctor_id, db)
    waiting = [e for e in queue if e.get("status") == "waiting"]
    if not waiting:
        return None
    head = waiting[0]
    head["status"] = "in_consult"
    head["called_at"] = datetime.now(timezone.utc).isoformat()

    if db is not None:
        try:
            from sqlalchemy import select
            from app.models import ConsultationQueue, QueueStatus
            row = (await db.execute(
                select(ConsultationQueue).where(ConsultationQueue.id == head.get("id"))
            )).scalar_one_or_none()
            if row:
                row.status = QueueStatus.IN_CONSULT
                row.called_at = datetime.now(timezone.utc)
                await db.flush()
        except Exception as exc:
            logger.warning("appointment_service.advance_queue_failed", error=str(exc))

    return head
