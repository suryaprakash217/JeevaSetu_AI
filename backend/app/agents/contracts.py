"""
Agent contracts — shared input/output schemas, enums, and type definitions.

All agents import from this module. Keeping contracts in one place means
the orchestrator can reason over a single unified type system.

SAFETY RULE: No schema may contain a field named "diagnosis". Agents
perform TRIAGE and RISK CATEGORISATION only.
"""
from __future__ import annotations

import enum
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal


# ── Enums ─────────────────────────────────────────────────────────────────────

class RiskLevel(str, enum.Enum):
    GREEN  = "green"    # Routine guidance / self-care
    YELLOW = "yellow"   # Healthcare consultation within 24-48h
    ORANGE = "orange"   # Same-day medical evaluation
    RED    = "red"      # Emergency — call 108 immediately

RISK_ORDER: dict[str, int] = {
    RiskLevel.GREEN: 0,
    RiskLevel.YELLOW: 1,
    RiskLevel.ORANGE: 2,
    RiskLevel.RED: 3,
}

class AgentName(str, enum.Enum):
    VOICE_TRIAGE   = "voice_triage_agent"
    SEVERITY       = "severity_agent"
    TELECONSULT    = "teleconsult_agent"
    STOCK          = "stock_agent"
    FOLLOWUP       = "followup_agent"
    ASHA_ASSISTANT = "asha_assistant_agent"
    EMERGENCY      = "emergency_agent"
    ORCHESTRATOR   = "orchestrator"

class RoutingDecision(str, enum.Enum):
    ROUTINE    = "routine"       # GREEN → self-care + optional followup
    CONSULT    = "consult"       # YELLOW → teleconsult or PHC visit
    URGENT     = "urgent"        # ORANGE → same-day PHC + check stock
    EMERGENCY  = "emergency"     # RED → 108 + nearest facility

class ActionType(str, enum.Enum):
    TRIAGE_COMPLETE         = "triage_complete"
    SEVERITY_CLASSIFIED     = "severity_classified"
    CONSULTATION_SCHEDULED  = "consultation_scheduled"
    STOCK_CHECKED           = "stock_checked"
    FOLLOWUP_SCHEDULED      = "followup_scheduled"
    ASHA_NOTIFIED           = "asha_notified"
    EMERGENCY_ESCALATED     = "emergency_escalated"
    HUMAN_REVIEW_FLAGGED    = "human_review_flagged"
    ROUTING_DECIDED         = "routing_decided"


# ── Hard-coded disclaimer (never AI-generated) ────────────────────────────────

DISCLAIMER_EN = (
    "⚠️ This is a preliminary AI-assisted triage assessment, not a medical diagnosis. "
    "It does not replace evaluation by a qualified healthcare professional. "
    "Always consult a doctor or visit your nearest PHC for any health concerns."
)
DISCLAIMER_GU = (
    "⚠️ આ એક પ્રારંભિક AI-સહાયિત ટ્રાઇએજ મૂલ્યાંકન છે, તબીબી નિદાન નથી. "
    "કોઈ પણ સ્વાસ્થ્ય ચિંતા માટે ડૉક્ટરની સલાહ લો."
)
DISCLAIMER_HI = (
    "⚠️ यह एक प्रारंभिक AI-सहायता ट्राइएज मूल्यांकन है, चिकित्सा निदान नहीं। "
    "किसी भी स्वास्थ्य संबंधी चिंता के लिए डॉक्टर से परामर्श करें।"
)

DISCLAIMERS: dict[str, str] = {
    "en": DISCLAIMER_EN,
    "gu": DISCLAIMER_GU,
    "hi": DISCLAIMER_HI,
}

def get_disclaimer(locale: str) -> str:
    return DISCLAIMERS.get(locale, DISCLAIMER_EN)


def new_session_id() -> str:
    """Generate a unique orchestration session ID."""
    return f"orch-{uuid.uuid4().hex[:12]}"


# ── Audit entry — written for every agent action ──────────────────────────────

@dataclass
class AuditEntry:
    """
    Immutable audit record written for every agent action.
    Stored in the agent_audit_logs table.
    """
    timestamp: datetime
    patient_id: str | None
    session_id: str | None
    agent: AgentName
    action: ActionType
    input_summary: str          # Truncated, never includes raw audio
    output_summary: str
    reason: str                 # WHY this action was taken
    confidence: float           # 0.0–1.0
    human_review_required: bool
    risk_level: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


# ── Agent step trace (per-agent reasoning record) ─────────────────────────────

@dataclass
class AgentStep:
    step: int
    agent: AgentName
    action: str
    input_summary: str
    observation: str
    elapsed_ms: int
    confidence: float = 0.0


# ── Shared inputs ─────────────────────────────────────────────────────────────

@dataclass
class PatientContext:
    """Minimal patient context passed into agents."""
    patient_id: str | None
    age: int | None = None
    sex: str | None = None                    # M | F | Other
    language: str = "gu"
    chronic_conditions: list[str] = field(default_factory=list)
    phc_id: str | None = None
    asha_worker_id: str | None = None
    village: str | None = None
    district: str | None = None


# ── Agent 1: Voice Triage ─────────────────────────────────────────────────────

@dataclass
class VoiceTriageInput:
    symptoms_raw: str           # Raw text from voice/keyboard input
    locale: str = "gu"          # gu | hi | en
    patient_context: PatientContext | None = None
    audio_duration_secs: float | None = None  # NOT audio data — duration only
    stt_provider: str = "browser"

@dataclass
class VoiceTriageOutput:
    symptoms: list[str]
    duration: str | None
    severity_reported: str | None       # mild | moderate | severe (patient-reported)
    warning_signs: list[str]
    vital_concerns: list[str]
    age_extracted: int | None
    sex_extracted: str | None
    language_detected: str
    structured: dict[str, Any]          # Full extraction dict
    confidence: float
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 2: Severity Classification ──────────────────────────────────────────

@dataclass
class SeverityInput:
    triage_output: VoiceTriageOutput
    patient_context: PatientContext | None = None
    session_id: str | None = None

@dataclass
class SeverityOutput:
    risk_level: RiskLevel
    recommended_action: str             # Single headline action
    recommendations: list[str]
    reasoning: list[str]                # Explainability chain — WHY
    warning_signs: list[str]
    requires_human_review: bool
    escalation_required: bool
    routing_decision: RoutingDecision
    disclaimer: str                     # ALWAYS hard-coded
    confidence: float
    source: str                         # rule_based | ibm_granite | hybrid
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 3: Teleconsultation ──────────────────────────────────────────────────

@dataclass
class TeleconsultInput:
    severity_output: SeverityOutput
    patient_context: PatientContext | None = None
    session_id: str | None = None
    preferred_time: str | None = None   # ISO datetime string
    preferred_mode: str = "video"       # video | audio | chat

@dataclass
class TeleconsultOutput:
    consult_id: str | None
    doctor_name: str | None
    scheduled_at: str | None
    mode: str
    priority: str                       # immediate | urgent | routine
    wait_mins: int
    phc_name: str | None
    phc_phone: str | None
    notes: str
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 4: Medicine Stock ────────────────────────────────────────────────────

@dataclass
class StockInput:
    severity_output: SeverityOutput
    phc_id: str
    symptoms: list[str]
    session_id: str | None = None

@dataclass
class StockItem:
    medicine_name: str
    status: str                         # adequate | low | critical | out_of_stock
    quantity: int
    unit: str
    days_remaining: int | None

@dataclass
class StockOutput:
    phc_id: str
    critical_items: list[StockItem]
    available_for_symptoms: list[StockItem]
    reorder_recommended: list[str]
    alternative_phc_id: str | None      # Nearest PHC with stock
    summary: str
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 5: Patient Follow-up ────────────────────────────────────────────────

@dataclass
class FollowupInput:
    patient_context: PatientContext
    severity_output: SeverityOutput
    session_id: str | None = None
    chronic_conditions: list[str] = field(default_factory=list)
    previous_followups: list[dict[str, Any]] = field(default_factory=list)

@dataclass
class FollowupOutput:
    followup_id: str | None
    due_date: str                       # ISO datetime
    channel: str                        # sms | whatsapp | call
    message_gu: str
    message_en: str
    urgency: str                        # routine | priority | urgent
    reason: str
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 6: ASHA Assistant ───────────────────────────────────────────────────

@dataclass
class AshaAssistantInput:
    query: str                          # ASHA worker's question (text)
    context: dict[str, Any]            # patient summary, recent triage, etc.
    asha_worker_id: str | None = None
    patient_id: str | None = None
    locale: str = "gu"

@dataclass
class AshaAssistantOutput:
    response: str
    action_items: list[str]
    resources: list[dict[str, str]]     # [{title, url/description}]
    requires_escalation: bool
    confidence: float
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Agent 7: Emergency Escalation ────────────────────────────────────────────

@dataclass
class EmergencyInput:
    severity_output: SeverityOutput
    patient_context: PatientContext | None = None
    session_id: str | None = None
    nearest_phc: dict[str, Any] | None = None

@dataclass
class EmergencyOutput:
    escalation_id: str
    actions_taken: list[str]
    asha_notified: bool
    phc_alerted: bool
    nearest_phc: dict[str, Any] | None
    emergency_contact: str              # e.g. "108"
    instructions: list[str]            # For patient / bystander
    disclaimer: str                    # ALWAYS hard-coded
    agent_steps: list[AgentStep]
    audit_entry: AuditEntry


# ── Orchestrator state ────────────────────────────────────────────────────────

@dataclass
class OrchestrationState:
    """
    Full state object that flows through the orchestrator.
    Each agent adds its output; the orchestrator uses accumulated state
    to decide the next step.
    """
    session_id: str
    patient_context: PatientContext | None
    locale: str

    # Inputs
    raw_input: str                          # Original symptom text

    # Agent outputs (populated as the pipeline progresses)
    triage_output: VoiceTriageOutput | None = None
    severity_output: SeverityOutput | None = None
    teleconsult_output: TeleconsultOutput | None = None
    stock_output: StockOutput | None = None
    followup_output: FollowupOutput | None = None
    asha_output: AshaAssistantOutput | None = None
    emergency_output: EmergencyOutput | None = None

    # Routing
    routing_decision: RoutingDecision | None = None

    # Full audit trail for this session
    audit_trail: list[AuditEntry] = field(default_factory=list)
    agent_steps: list[AgentStep] = field(default_factory=list)

    # Final WHY chain — human-readable explanation of every decision
    why_chain: list[str] = field(default_factory=list)

    # Timing
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: datetime | None = None

    # Status
    is_complete: bool = False
    error: str | None = None


@dataclass
class OrchestrationResult:
    """Returned to the API layer from the orchestrator."""
    session_id: str
    routing_decision: RoutingDecision
    risk_level: RiskLevel

    # Core triage result
    symptoms: list[str]
    duration: str | None
    warning_signs: list[str]
    recommended_action: str
    recommendations: list[str]
    reasoning: list[str]
    requires_human_review: bool
    escalation_required: bool
    disclaimer: str                     # ALWAYS hard-coded

    # Downstream outputs (present based on routing decision)
    teleconsult: TeleconsultOutput | None
    stock: StockOutput | None
    followup: FollowupOutput | None
    emergency: EmergencyOutput | None

    # Full explainability
    why_chain: list[str]
    audit_trail: list[AuditEntry]
    agent_steps: list[AgentStep]

    confidence: float
    ai_provider: str
    elapsed_ms: int
