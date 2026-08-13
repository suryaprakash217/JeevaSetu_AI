"""
SQLAlchemy ORM models — all database tables for JeevaSetu AI.
"""
from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, Column, DateTime, Enum, Float, ForeignKey,
    Integer, String, Text, JSON, UniqueConstraint, Index,
)
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy.orm import relationship

from app.core.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


# ── Enums ─────────────────────────────────────────────────────────────────────

class UserRole(str, enum.Enum):
    PATIENT = "patient"
    ASHA_WORKER = "asha_worker"
    PHC_STAFF = "phc_staff"
    ADMINISTRATOR = "administrator"


class SeverityLevel(str, enum.Enum):
    GREEN = "green"
    YELLOW = "yellow"
    ORANGE = "orange"
    RED = "red"


class ConsultationStatus(str, enum.Enum):
    SCHEDULED   = "scheduled"
    CONFIRMED   = "confirmed"
    IN_PROGRESS = "in_progress"
    COMPLETED   = "completed"
    CANCELLED   = "cancelled"
    NO_SHOW     = "no_show"


class AppointmentPriority(str, enum.Enum):
    IMMEDIATE = "immediate"   # RED  — 0 min wait
    URGENT    = "urgent"      # ORANGE — ≤15 min
    ROUTINE   = "routine"     # YELLOW — ≤45 min
    ELECTIVE  = "elective"    # GREEN  — scheduled


class AppointmentMode(str, enum.Enum):
    VIDEO = "video"
    AUDIO = "audio"
    CHAT  = "chat"
    IN_PERSON = "in_person"


class QueueStatus(str, enum.Enum):
    WAITING   = "waiting"
    IN_CONSULT = "in_consult"
    DONE      = "done"
    SKIPPED   = "skipped"


class InventoryStatus(str, enum.Enum):
    ADEQUATE = "adequate"
    LOW = "low"
    CRITICAL = "critical"
    OUT_OF_STOCK = "out_of_stock"


class TransactionType(str, enum.Enum):
    RECEIPT     = "receipt"       # Stock received from district store
    DISPENSED   = "dispensed"     # Given to patient
    ADJUSTMENT  = "adjustment"    # Correction / expiry write-off
    TRANSFER_IN = "transfer_in"   # Received from another PHC
    TRANSFER_OUT = "transfer_out" # Sent to another PHC


class AlertSeverity(str, enum.Enum):
    INFO     = "info"
    WARNING  = "warning"
    CRITICAL = "critical"


class AlertType(str, enum.Enum):
    LOW_STOCK    = "low_stock"
    OUT_OF_STOCK = "out_of_stock"
    EXPIRY_SOON  = "expiry_soon"
    RUNOUT_PRED  = "runout_prediction"   # AI-predicted runout
    TRANSFER_REC = "transfer_recommended"


class FollowupStatus(str, enum.Enum):
    PENDING = "pending"
    SENT = "sent"
    ACKNOWLEDGED = "acknowledged"
    FAILED = "failed"


# ── Users & Auth ──────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=_uuid)
    email = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.PATIENT)
    language_pref = Column(String, default="gu")   # gu | hi | en
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    # Relations
    asha_profile = relationship("ASHAWorkerProfile", back_populates="user", uselist=False)
    phc_profile = relationship("PHCStaffProfile", back_populates="user", uselist=False)
    audit_logs = relationship("AuditLog", back_populates="actor")
    triage_sessions = relationship("TriageSession", back_populates="created_by_user")


class ASHAWorkerProfile(Base):
    __tablename__ = "asha_worker_profiles"

    id = Column(String, primary_key=True, default=_uuid)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    phc_id = Column(String, ForeignKey("phcs.id"), nullable=True)
    village = Column(String, nullable=False)
    district = Column(String, nullable=True)
    is_verified = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=_now)

    user = relationship("User", back_populates="asha_profile")
    phc = relationship("PHC", back_populates="asha_workers")
    patients = relationship("Patient", back_populates="asha_worker")


class PHCStaffProfile(Base):
    __tablename__ = "phc_staff_profiles"

    id = Column(String, primary_key=True, default=_uuid)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    phc_id = Column(String, ForeignKey("phcs.id"), nullable=True)
    designation = Column(String, nullable=True)
    license_number = Column(String, nullable=True)
    is_available = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=_now)

    user = relationship("User", back_populates="phc_profile")
    phc = relationship("PHC", back_populates="staff")
    consultations = relationship("Consultation", back_populates="doctor")


# ── PHC ───────────────────────────────────────────────────────────────────────

class PHC(Base):
    __tablename__ = "phcs"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False)
    district = Column(String, nullable=False)
    state = Column(String, default="Gujarat")
    phone = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now)

    asha_workers = relationship("ASHAWorkerProfile", back_populates="phc")
    staff = relationship("PHCStaffProfile", back_populates="phc")
    inventory = relationship("Inventory", back_populates="phc")


# ── Patient ───────────────────────────────────────────────────────────────────

class Patient(Base):
    __tablename__ = "patients"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False)
    name_gu = Column(String, nullable=True)
    dob = Column(DateTime(timezone=True), nullable=True)
    gender = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    village = Column(String, nullable=False)
    district = Column(String, nullable=True)
    asha_worker_id = Column(String, ForeignKey("asha_worker_profiles.id"), nullable=True)
    language_pref = Column(String, default="gu")
    chronic_conditions = Column(JSON, default=list)   # list[str]
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    asha_worker = relationship("ASHAWorkerProfile", back_populates="patients")
    triage_sessions = relationship("TriageSession", back_populates="patient")
    consultations = relationship("Consultation", back_populates="patient")
    followup_reminders = relationship("FollowupReminder", back_populates="patient")


# ── Triage ────────────────────────────────────────────────────────────────────

class TriageSession(Base):
    __tablename__ = "triage_sessions"

    id = Column(String, primary_key=True, default=_uuid)
    patient_id = Column(String, ForeignKey("patients.id"), nullable=True)
    created_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    symptoms_raw = Column(Text, nullable=False)
    symptoms_structured = Column(JSON, nullable=True)
    severity = Column(Enum(SeverityLevel), nullable=False)
    rationale = Column(Text, nullable=False)
    recommendations = Column(JSON, default=list)     # list[str]
    disclaimer = Column(Text, nullable=False)
    escalation_required = Column(Boolean, default=False)
    audio_url = Column(String, nullable=True)
    language_used = Column(String, default="gu")
    agent_trace = Column(JSON, nullable=True)        # reasoning steps
    ai_provider = Column(String, nullable=True)      # ibm_granite | rule_based
    created_at = Column(DateTime(timezone=True), default=_now)

    patient = relationship("Patient", back_populates="triage_sessions")
    created_by_user = relationship("User", back_populates="triage_sessions")
    consultations = relationship("Consultation", back_populates="triage_session")


# ── Consultation ──────────────────────────────────────────────────────────────

class Consultation(Base):
    __tablename__ = "consultations"

    id = Column(String, primary_key=True, default=_uuid)
    triage_session_id = Column(String, ForeignKey("triage_sessions.id"), nullable=True)
    patient_id = Column(String, ForeignKey("patients.id"), nullable=False)
    doctor_id = Column(String, ForeignKey("phc_staff_profiles.id"), nullable=True)
    scheduled_at = Column(DateTime(timezone=True), nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(Enum(ConsultationStatus), default=ConsultationStatus.SCHEDULED)
    # Teleconsult extended fields
    priority = Column(Enum(AppointmentPriority), default=AppointmentPriority.ROUTINE)
    mode = Column(Enum(AppointmentMode), default=AppointmentMode.VIDEO)
    duration_minutes = Column(Integer, nullable=True)
    notes = Column(Text, nullable=True)
    # Clinician-facing summary (AI-generated, safe — no diagnosis)
    clinical_summary = Column(JSON, nullable=True)
    # Follow-up
    followup_date = Column(DateTime(timezone=True), nullable=True)
    followup_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    triage_session = relationship("TriageSession", back_populates="consultations")
    patient = relationship("Patient", back_populates="consultations")
    doctor = relationship("PHCStaffProfile", back_populates="consultations")
    prescriptions = relationship("Prescription", back_populates="consultation")
    queue_entry = relationship("ConsultationQueue", back_populates="consultation", uselist=False)


# ── Doctor availability windows ───────────────────────────────────────────────

class DoctorAvailability(Base):
    """
    Time-blocked availability windows for PHC doctors.
    One row per availability slot (e.g. "Mon 09:00–12:00").
    """
    __tablename__ = "doctor_availability"
    __table_args__ = (Index("ix_da_doctor_date", "doctor_id", "date"),)

    id = Column(String, primary_key=True, default=_uuid)
    doctor_id = Column(String, ForeignKey("phc_staff_profiles.id"), nullable=False)
    phc_id = Column(String, ForeignKey("phcs.id"), nullable=False)
    date = Column(DateTime(timezone=True), nullable=False)        # date of availability window
    start_time = Column(String, nullable=False)                   # "09:00"
    end_time = Column(String, nullable=False)                     # "13:00"
    slot_duration_minutes = Column(Integer, default=15)
    max_appointments = Column(Integer, default=8)
    booked_count = Column(Integer, default=0)
    is_available = Column(Boolean, default=True)
    mode = Column(Enum(AppointmentMode), default=AppointmentMode.VIDEO)
    created_at = Column(DateTime(timezone=True), default=_now)

    doctor = relationship("PHCStaffProfile", foreign_keys=[doctor_id])


# ── Consultation queue ────────────────────────────────────────────────────────

class ConsultationQueue(Base):
    """
    Real-time queue for a doctor's session.
    Priority patients jump ahead of routine ones.
    """
    __tablename__ = "consultation_queue"
    __table_args__ = (Index("ix_cq_doctor_date", "doctor_id", "queue_date"),)

    id = Column(String, primary_key=True, default=_uuid)
    consultation_id = Column(String, ForeignKey("consultations.id"), nullable=False)
    doctor_id = Column(String, ForeignKey("phc_staff_profiles.id"), nullable=False)
    patient_id = Column(String, ForeignKey("patients.id"), nullable=False)
    phc_id = Column(String, nullable=False)
    queue_date = Column(DateTime(timezone=True), nullable=False)
    queue_position = Column(Integer, nullable=False)             # 1-based; 1 = next
    priority = Column(Enum(AppointmentPriority), default=AppointmentPriority.ROUTINE)
    status = Column(Enum(QueueStatus), default=QueueStatus.WAITING)
    estimated_wait_minutes = Column(Integer, nullable=True)
    called_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now)

    consultation = relationship("Consultation", back_populates="queue_entry")
    doctor = relationship("PHCStaffProfile", foreign_keys=[doctor_id])
    patient = relationship("Patient", foreign_keys=[patient_id])


class Prescription(Base):
    __tablename__ = "prescriptions"

    id = Column(String, primary_key=True, default=_uuid)
    consultation_id = Column(String, ForeignKey("consultations.id"), unique=True, nullable=False)
    medicines = Column(JSON, default=list)           # list[{name, dosage, duration, instructions}]
    instructions_gu = Column(Text, nullable=True)
    instructions_en = Column(Text, nullable=True)
    issued_at = Column(DateTime(timezone=True), default=_now)

    consultation = relationship("Consultation", back_populates="prescriptions")


# ── Medicine catalogue ────────────────────────────────────────────────────────

class Medicine(Base):
    """
    Master medicine catalogue. One row per medicine, shared across all PHCs.
    Inventory rows reference medicine_name (denormalised for query simplicity).
    """
    __tablename__ = "medicines"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False, unique=True, index=True)
    name_gu = Column(String, nullable=True)               # Gujarati name
    generic_name = Column(String, nullable=True)
    category = Column(String, nullable=True)              # antibiotic | analgesic | vaccine | …
    unit = Column(String, default="tablets")              # tablets | sachets | vials | kits
    standard_daily_consumption = Column(Float, default=5.0)  # units/day baseline
    reorder_threshold_default = Column(Integer, default=100)
    is_essential = Column(Boolean, default=True)          # WHO essential medicine list
    created_at = Column(DateTime(timezone=True), default=_now)


# ── Inventory ─────────────────────────────────────────────────────────────────

class Inventory(Base):
    """
    Per-PHC stock record for each medicine.
    daily_consumption is updated from StockTransaction history (rolling 30-day avg).
    """
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("phc_id", "medicine_name", name="uq_phc_medicine"),
    )

    id = Column(String, primary_key=True, default=_uuid)
    phc_id = Column(String, ForeignKey("phcs.id"), nullable=False)
    medicine_name = Column(String, nullable=False, index=True)
    medicine_name_gu = Column(String, nullable=True)
    generic_name = Column(String, nullable=True)
    quantity = Column(Integer, default=0)
    unit = Column(String, default="tablets")
    reorder_threshold = Column(Integer, default=50)
    status = Column(Enum(InventoryStatus), default=InventoryStatus.ADEQUATE)
    expiry_date = Column(DateTime(timezone=True), nullable=True)
    # Computed analytics — updated by the stock agent / background job
    daily_consumption = Column(Float, default=5.0)       # avg units consumed per day
    days_remaining = Column(Integer, nullable=True)       # quantity / daily_consumption
    predicted_runout_date = Column(DateTime(timezone=True), nullable=True)
    updated_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    last_updated = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    phc = relationship("PHC", back_populates="inventory")
    transactions = relationship("StockTransaction", back_populates="inventory_item",
                                order_by="StockTransaction.created_at.desc()")
    alerts = relationship("StockAlert", back_populates="inventory_item")


# ── Stock transactions ────────────────────────────────────────────────────────

class StockTransaction(Base):
    """
    Immutable ledger of every stock movement at every PHC.
    Used to compute daily_consumption rolling averages.
    """
    __tablename__ = "stock_transactions"
    __table_args__ = (
        Index("ix_st_phc_medicine", "phc_id", "medicine_name"),
        Index("ix_st_created", "created_at"),
    )

    id = Column(String, primary_key=True, default=_uuid)
    inventory_id = Column(String, ForeignKey("inventory.id"), nullable=False)
    phc_id = Column(String, nullable=False)              # denormalised for query speed
    medicine_name = Column(String, nullable=False)       # denormalised
    transaction_type = Column(Enum(TransactionType), nullable=False)
    quantity_delta = Column(Integer, nullable=False)     # +ve = in, –ve = out
    quantity_after = Column(Integer, nullable=False)     # snapshot after transaction
    reference_id = Column(String, nullable=True)         # prescription_id / transfer_id
    notes = Column(String, nullable=True)
    recorded_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)

    inventory_item = relationship("Inventory", back_populates="transactions")


# ── Stock alerts ──────────────────────────────────────────────────────────────

class StockAlert(Base):
    """
    AI-generated or rule-triggered alerts for medicine shortages and expiry.
    Cleared when stock is replenished or the alert is acknowledged.
    """
    __tablename__ = "stock_alerts"
    __table_args__ = (
        Index("ix_sa_phc_active", "phc_id", "is_active"),
    )

    id = Column(String, primary_key=True, default=_uuid)
    inventory_id = Column(String, ForeignKey("inventory.id"), nullable=False)
    phc_id = Column(String, nullable=False, index=True)
    medicine_name = Column(String, nullable=False)
    alert_type = Column(Enum(AlertType), nullable=False)
    severity = Column(Enum(AlertSeverity), nullable=False)
    message = Column(Text, nullable=False)               # human-readable alert text
    days_until_event = Column(Integer, nullable=True)    # days until runout / expiry
    suggested_action = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, index=True)
    acknowledged_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now, nullable=False)

    inventory_item = relationship("Inventory", back_populates="alerts")


# ── Follow-up ─────────────────────────────────────────────────────────────────

class FollowupReminder(Base):
    __tablename__ = "followup_reminders"

    id = Column(String, primary_key=True, default=_uuid)
    patient_id = Column(String, ForeignKey("patients.id"), nullable=False)
    due_date = Column(DateTime(timezone=True), nullable=False)
    channel = Column(String, default="sms")          # sms | whatsapp | call
    status = Column(Enum(FollowupStatus), default=FollowupStatus.PENDING)
    message_gu = Column(Text, nullable=True)
    message_en = Column(Text, nullable=True)
    condition = Column(String, nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now)

    patient = relationship("Patient", back_populates="followup_reminders")


# ── Audit Log (general — user actions) ───────────────────────────────────────

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, default=_uuid)
    actor_id = Column(String, ForeignKey("users.id"), nullable=True)
    action = Column(String, nullable=False)
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=True)
    payload = Column(JSON, nullable=True)
    ip_address = Column(String, nullable=True)
    user_agent = Column(String, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=_now)

    actor = relationship("User", back_populates="audit_logs")


# ── Agent Audit Log (agent actions — one row per agent step) ──────────────────

class AgentAuditLog(Base):
    """
    Immutable audit trail for every agent action in the orchestration pipeline.

    Schema matches AuditEntry dataclass in app/agents/contracts.py.

    Fields:
      timestamp            — when the action occurred (UTC)
      patient_id           — patient this action relates to (nullable — anon triage allowed)
      session_id           — orchestration session ID (groups all steps in one triage run)
      agent                — which agent took this action (e.g. "severity_agent")
      action               — what action was taken (e.g. "severity_classified")
      input_summary        — truncated (≤500 chars), never contains raw audio or full PII
      output_summary       — truncated result description
      reason               — WHY this action was taken (human-readable)
      confidence           — 0.0–1.0 agent confidence
      human_review_required — whether a clinician must review this
      risk_level           — risk level at time of action (nullable)
      extra                — additional metadata (JSON, optional)
    """
    __tablename__ = "agent_audit_logs"

    id = Column(String, primary_key=True, default=_uuid)
    patient_id = Column(String, nullable=True, index=True)
    session_id = Column(String, nullable=True, index=True)
    agent = Column(String, nullable=False, index=True)
    action = Column(String, nullable=False)
    input_summary = Column(Text, nullable=False)
    output_summary = Column(Text, nullable=False)
    reason = Column(Text, nullable=False)
    confidence = Column(Float, nullable=False, default=0.0)
    human_review_required = Column(Boolean, nullable=False, default=False)
    risk_level = Column(String, nullable=True)
    extra = Column(JSON, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=_now, nullable=False)
