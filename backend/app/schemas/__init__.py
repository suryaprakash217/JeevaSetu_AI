"""
Pydantic schemas — request/response models for all API endpoints.
Separate from SQLAlchemy ORM models.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator


# ── Auth ──────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: str
    user_id: str
    name: str


class RefreshRequest(BaseModel):
    refresh_token: str


# ── Users ─────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1, max_length=200)
    phone: Optional[str] = None
    role: str = "patient"
    language_pref: str = "gu"


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    phone: Optional[str]
    role: str
    language_pref: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Triage — typed schemas ────────────────────────────────────────────────────

class WarningSign(BaseModel):
    """A single alarming clinical feature identified during triage."""
    label: str
    severity: str = "moderate"          # mild | moderate | severe | critical
    action_required: str = ""


class RecommendedAction(BaseModel):
    """A single ordered recommended action for the patient."""
    priority: int                        # 1-based; 1 = most important
    action: str
    urgency: str = "routine"            # immediate | urgent | today | routine
    category: str = "general"          # emergency | consult | self_care | general


class PatientSymptoms(BaseModel):
    """Structured symptom data extracted from voice/text input."""
    raw_input: str = Field(min_length=1, max_length=3000)
    primary: list[str] = []             # main symptoms
    associated: list[str] = []         # secondary symptoms
    duration: Optional[str] = None
    severity_reported: Optional[str] = None  # mild | moderate | severe (patient-reported)
    vital_concerns: list[str] = []
    warning_signs: list[str] = []
    age: Optional[int] = None
    sex: Optional[str] = None          # M | F | Other
    language_detected: str = "gu"


class RiskAssessment(BaseModel):
    """
    4-level risk assessment output.

    SAFETY: never contains a diagnosis field.
    disclaimer is ALWAYS hard-coded — never LLM-generated.
    """
    risk_level: str                     # green | yellow | orange | red
    routing_decision: str               # routine | consult | urgent | emergency
    confidence: float
    source: str                         # rule_based | ibm_granite | hybrid
    reasoning: list[str]                # WHY chain
    warning_signs: list[WarningSign]
    recommended_actions: list[RecommendedAction]
    requires_human_review: bool         # always True for yellow/orange/red
    escalation_required: bool           # True only for RED
    disclaimer: str                     # ALWAYS hard-coded


class TriageSessionCreate(BaseModel):
    """Open a new triage session — returns session_id for subsequent calls."""
    patient_id: Optional[str] = None
    locale: str = "gu"
    age: Optional[int] = None
    sex: Optional[str] = None
    chronic_conditions: list[str] = []
    phc_id: str = "phc-1"

    @field_validator("locale")
    @classmethod
    def validate_locale(cls, v: str) -> str:
        return v if v in ("gu", "hi", "en") else "gu"


class TriageSessionOut(BaseModel):
    """Created triage session — returned from POST /api/triage/session."""
    session_id: str
    patient_id: Optional[str]
    locale: str
    status: str = "open"                # open | analysing | complete | failed
    created_at: datetime


class TranscribeRequest(BaseModel):
    """Server-side transcription request (alternative to browser STT)."""
    session_id: str
    locale: str = "gu"
    audio_duration_secs: Optional[float] = None


class TriageAnalyzeRequest(BaseModel):
    """Submit symptoms for analysis — core triage trigger."""
    session_id: str
    symptoms_raw: str = Field(min_length=3, max_length=3000)
    locale: str = "gu"
    patient_id: Optional[str] = None
    age: Optional[int] = None
    sex: Optional[str] = None
    chronic_conditions: list[str] = []
    phc_id: str = "phc-1"
    include_stock_check: bool = True
    include_trace: bool = False

    @field_validator("locale")
    @classmethod
    def validate_locale(cls, v: str) -> str:
        return v if v in ("gu", "hi", "en") else "gu"


class TeleconsultResult(BaseModel):
    """Teleconsultation scheduled by the TeleconsultAgent."""
    consult_id: Optional[str]
    doctor_name: Optional[str]
    scheduled_at: Optional[str]
    mode: str
    priority: str                       # immediate | urgent | routine
    wait_mins: int
    phc_name: Optional[str]
    phc_phone: Optional[str]
    notes: str


class FollowUpResult(BaseModel):
    """Follow-up reminder created by the FollowupAgent."""
    followup_id: Optional[str]
    due_date: str
    channel: str                        # sms | whatsapp | call
    message_gu: str
    message_en: str
    urgency: str                        # routine | priority | urgent
    reason: str


class EmergencyResult(BaseModel):
    """Emergency escalation created by the EmergencyAgent."""
    escalation_id: str
    actions_taken: list[str]
    asha_notified: bool
    phc_alerted: bool
    nearest_phc: Optional[dict[str, Any]]
    emergency_contact: str
    instructions: list[str]
    disclaimer: str


class TriageResult(BaseModel):
    """
    Full triage result from the orchestrator pipeline.

    Returned by POST /api/triage/analyze and GET /api/triage/{id}.
    Includes core risk assessment plus downstream agent outputs.

    SAFETY:
    - disclaimer is ALWAYS hard-coded — never LLM-generated
    - no field named 'diagnosis' is ever present
    - requires_human_review=True is enforced by code, not AI
    """
    session_id: str
    status: str                         # complete | failed | partial

    # Core triage
    risk_level: str                     # green | yellow | orange | red
    routing_decision: str
    symptoms: list[str]
    duration: Optional[str]
    warning_signs: list[str]
    recommended_action: str
    recommendations: list[str]
    reasoning: list[str]
    requires_human_review: bool
    escalation_required: bool
    disclaimer: str                     # ALWAYS hard-coded

    # Downstream agent outputs (present based on routing)
    teleconsult: Optional[TeleconsultResult]
    followup: Optional[FollowUpResult]
    emergency: Optional[EmergencyResult]

    # Meta
    confidence: float
    source: str
    ai_provider: str
    why_chain: list[str]
    symptoms_structured: Optional[dict[str, Any]]
    agent_trace: Optional[list[dict[str, Any]]]
    elapsed_ms: int
    created_at: datetime


# ── Teleconsultation requests ─────────────────────────────────────────────────

class TeleconsultationRequest(BaseModel):
    """Patient requests a teleconsultation — wired from triage or standalone."""
    patient_id: str
    triage_session_id: Optional[str] = None
    triage_result_session_id: Optional[str] = None  # orchestrator session_id
    phc_id: str = "phc-1"
    preferred_mode: str = "video"
    preferred_datetime: Optional[datetime] = None
    notes: Optional[str] = None
    locale: str = "gu"
    priority: str = "routine"          # immediate | urgent | routine

    @field_validator("preferred_mode")
    @classmethod
    def validate_mode(cls, v: str) -> str:
        return v if v in ("video", "audio", "chat", "in_person") else "video"

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: str) -> str:
        return v if v in ("immediate", "urgent", "routine") else "routine"


class TeleconsultationOut(BaseModel):
    """Teleconsultation record returned to the frontend."""
    id: str
    patient_id: str
    triage_session_id: Optional[str]
    doctor_name: Optional[str]
    phc_name: Optional[str]
    phc_phone: Optional[str]
    scheduled_at: Optional[datetime]
    status: str
    priority: str
    mode: str
    wait_mins: int
    notes: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Follow-up tasks ───────────────────────────────────────────────────────────

class FollowUpTask(BaseModel):
    """Create a patient follow-up reminder task."""
    patient_id: str
    triage_session_id: Optional[str] = None
    due_date: datetime
    channel: str = "whatsapp"           # sms | whatsapp | call
    urgency: str = "routine"           # urgent | priority | routine
    message_en: str = Field(min_length=1, max_length=1000)
    message_gu: str = Field(min_length=1, max_length=1000)
    condition: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("channel")
    @classmethod
    def validate_channel(cls, v: str) -> str:
        return v if v in ("sms", "whatsapp", "call") else "whatsapp"

    @field_validator("urgency")
    @classmethod
    def validate_urgency(cls, v: str) -> str:
        return v if v in ("urgent", "priority", "routine") else "routine"


class FollowUpTaskOut(BaseModel):
    """Follow-up task record returned to the frontend."""
    id: str
    patient_id: str
    triage_session_id: Optional[str] = None
    due_date: datetime
    channel: str
    urgency: str
    status: str                         # pending | sent | acknowledged | failed
    message_en: str
    message_gu: str
    condition: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Legacy aliases (kept for backward compat) ─────────────────────────────────

class TriageRequest(BaseModel):
    """Legacy triage request — kept for backward compatibility with /triage/ endpoint."""
    symptoms_raw: str = Field(min_length=3, max_length=3000)
    patient_id: Optional[str] = None
    locale: str = "gu"
    include_trace: bool = False

    @field_validator("locale")
    @classmethod
    def validate_locale(cls, v: str) -> str:
        return v if v in ("gu", "hi", "en") else "gu"


class TriageResponse(BaseModel):
    """
    Legacy canonical triage result schema.

    Matches frontend TriageResultSchema and TriageOutput dataclass.

    risk_level: green | yellow | orange | red  (4-level scale)
    disclaimer: ALWAYS hard-coded — never AI-generated
    """
    session_id: str
    # Core triage result
    risk_level: str                                # green | yellow | orange | red
    symptoms: list[str]                            # flat list for display
    duration: Optional[str]
    warning_signs: list[str]
    recommended_action: str
    recommendations: list[str]
    reasoning: list[str]                           # explainability chain
    requires_human_review: bool                    # always True for yellow/orange/red
    escalation_required: bool
    # Meta
    disclaimer: str                                # ALWAYS hard-coded
    confidence: float
    source: str                                    # rule_based | ibm_granite | hybrid
    ai_provider: str
    symptoms_structured: Optional[dict[str, Any]]
    agent_trace: Optional[list[dict[str, Any]]] = None
    created_at: datetime


# ── Patients ──────────────────────────────────────────────────────────────────

class PatientCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    name_gu: Optional[str] = None
    dob: Optional[datetime] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    village: str = Field(min_length=1)
    district: Optional[str] = None
    language_pref: str = "gu"
    chronic_conditions: list[str] = []


class PatientOut(BaseModel):
    id: str
    name: str
    name_gu: Optional[str]
    village: str
    district: Optional[str]
    gender: Optional[str]
    phone: Optional[str]
    language_pref: str
    chronic_conditions: list[str]
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Inventory ─────────────────────────────────────────────────────────────────

class InventoryUpdate(BaseModel):
    phc_id: str
    medicine_name: str
    quantity: int = Field(ge=0)
    reorder_threshold: Optional[int] = None
    expiry_date: Optional[datetime] = None
    daily_consumption: Optional[float] = None


class InventoryOut(BaseModel):
    id: str
    phc_id: str
    medicine_name: str
    medicine_name_gu: Optional[str]
    quantity: int
    unit: str
    reorder_threshold: int
    status: str
    expiry_date: Optional[datetime]
    daily_consumption: float
    days_remaining: Optional[int]
    predicted_runout_date: Optional[datetime]
    last_updated: datetime

    model_config = {"from_attributes": True}


# ── Stock transactions ────────────────────────────────────────────────────────

class StockTransactionCreate(BaseModel):
    phc_id: str
    medicine_name: str
    transaction_type: str           # receipt | dispensed | adjustment | transfer_in | transfer_out
    quantity_delta: int             # positive = in, negative = out
    reference_id: Optional[str] = None
    notes: Optional[str] = None


class StockTransactionOut(BaseModel):
    id: str
    phc_id: str
    medicine_name: str
    transaction_type: str
    quantity_delta: int
    quantity_after: int
    notes: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Stock alerts ──────────────────────────────────────────────────────────────

class StockAlertOut(BaseModel):
    id: str
    phc_id: str
    medicine_name: str
    alert_type: str
    severity: str
    message: str
    days_until_event: Optional[int]
    suggested_action: Optional[str]
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Stock intelligence (NL query responses) ───────────────────────────────────

class RunoutRisk(BaseModel):
    """PHC predicted to run out of a medicine within N days."""
    phc_id: str
    phc_name: str
    district: str
    medicine_name: str
    quantity: int
    unit: str
    daily_consumption: float
    days_remaining: int
    predicted_runout_date: str
    status: str

class RunoutQueryResult(BaseModel):
    medicine: str
    within_days: int
    at_risk_phcs: list[RunoutRisk]
    summary: str
    generated_at: datetime


class CriticallyLowItem(BaseModel):
    phc_id: str
    phc_name: str
    district: str
    medicine_name: str
    quantity: int
    unit: str
    reorder_threshold: int
    status: str                  # critical | out_of_stock
    days_remaining: Optional[int]


class CriticallyLowResult(BaseModel):
    total: int
    items: list[CriticallyLowItem]
    summary: str
    generated_at: datetime


class ExpiryRiskItem(BaseModel):
    phc_id: str
    phc_name: str
    district: str
    medicine_name: str
    quantity: int
    unit: str
    expiry_date: str
    days_until_expiry: int
    urgency: str                 # expired | critical (≤30d) | warning (≤90d)


class ExpiryQueryResult(BaseModel):
    within_days: int
    total: int
    items: list[ExpiryRiskItem]
    summary: str
    generated_at: datetime


class TransferRecommendation(BaseModel):
    medicine_name: str
    from_phc_id: str
    from_phc_name: str
    from_district: str
    from_quantity: int
    to_phc_id: str
    to_phc_name: str
    to_district: str
    to_quantity: int
    to_days_remaining: Optional[int]
    recommended_transfer_qty: int
    reason: str


class TransferQueryResult(BaseModel):
    total: int
    recommendations: list[TransferRecommendation]
    summary: str
    generated_at: datetime


# ── PHC map data ──────────────────────────────────────────────────────────────

class PHCMapItem(BaseModel):
    phc_id: str
    phc_name: str
    district: str
    latitude: Optional[float]
    longitude: Optional[float]
    total_medicines: int
    adequate: int
    low: int
    critical: int
    out_of_stock: int
    active_alerts: int
    overall_status: str          # green | yellow | orange | red


class PHCMapResult(BaseModel):
    phcs: list[PHCMapItem]
    generated_at: datetime
    total_phcs: int
    phcs_with_critical: int


# ── Teleconsultation ─────────────────────────────────────────────────────────

class AppointmentRequest(BaseModel):
    """Patient requests a consultation after triage."""
    patient_id: str
    triage_session_id: Optional[str] = None
    phc_id: str = "phc-1"
    preferred_mode: str = "video"
    preferred_datetime: Optional[datetime] = None
    notes: Optional[str] = None
    locale: str = "gu"

    @field_validator("preferred_mode")
    @classmethod
    def validate_mode(cls, v: str) -> str:
        return v if v in ("video", "audio", "chat", "in_person") else "video"


class AppointmentOut(BaseModel):
    id: str
    patient_id: str
    triage_session_id: Optional[str]
    doctor_id: Optional[str]
    doctor_name: Optional[str]
    phc_id: Optional[str]
    phc_name: Optional[str]
    scheduled_at: Optional[datetime]
    status: str
    priority: str
    mode: str
    wait_mins: int
    queue_position: Optional[int]
    notes: Optional[str]
    followup_date: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class AppointmentStatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None
    followup_date: Optional[datetime] = None
    followup_notes: Optional[str] = None
    duration_minutes: Optional[int] = None


class QueueEntryOut(BaseModel):
    id: str
    consultation_id: str
    patient_id: str
    doctor_id: str
    queue_position: int
    priority: str
    status: str
    estimated_wait_minutes: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}


class DoctorAvailabilitySlot(BaseModel):
    doctor_id: str
    doctor_name: str
    phc_id: str
    phc_name: str
    date: str
    start_time: str
    end_time: str
    slots_remaining: int
    mode: str


class DoctorAvailabilityCreate(BaseModel):
    doctor_id: str
    phc_id: str
    date: datetime
    start_time: str
    end_time: str
    slot_duration_minutes: int = 15
    max_appointments: int = 8
    mode: str = "video"


class ClinicalQuestion(BaseModel):
    question: str
    reason: str
    urgency: str


class ClinicalSummary(BaseModel):
    """
    AI-generated pre-consultation brief for the clinician.
    SAFETY: Contains NO diagnosis. States reported symptoms only.
    Clinician retains full medical decision-making responsibility.
    """
    consultation_id: str
    patient_id: str
    patient_name: str
    patient_age: Optional[int]
    patient_sex: Optional[str]
    patient_village: str
    language_pref: str
    chronic_conditions: list[str]
    reported_symptoms: list[str]
    symptom_duration: Optional[str]
    severity_reported: Optional[str]
    risk_level: str
    warning_signs: list[str]
    escalation_required: bool
    triage_summary: str
    triage_reasoning: list[str]
    ai_disclaimer: str
    previous_followups: list[dict[str, Any]]
    previous_triage_count: int
    last_triage_date: Optional[datetime]
    clinician_questions: list[ClinicalQuestion]
    generated_at: datetime
    ai_provider: str
    safety_note: str


# ── Voice / STT ───────────────────────────────────────────────────────────────

class TranscribeResponse(BaseModel):
    transcript: str
    confidence: float
    language_detected: str
    provider: str


# ── Command Center ────────────────────────────────────────────────────────────

class DashboardStats(BaseModel):
    total_today: int
    severity_breakdown: dict[str, int]
    stock_alerts: int
    pending_followups: int
    available_doctors: int


# ── WebSocket ─────────────────────────────────────────────────────────────────

class WSMessage(BaseModel):
    type: str                           # triage_update | alert | ping
    payload: dict[str, Any] = {}
