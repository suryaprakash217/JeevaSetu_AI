"""
Orchestrator API endpoint.

POST /api/v1/orchestrate/triage     — full patient triage pipeline
POST /api/v1/orchestrate/asha-query — ASHA assistant on-demand
GET  /api/v1/orchestrate/audit      — audit trail query

The orchestrator runs all 7 agents in a deterministic sequence.
Results include the full WHY chain and agent audit trail.

DISCLAIMER: Preliminary triage only — NOT a medical diagnosis.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel, Field, field_validator

from app.core.database import get_db
from app.models import User, AgentAuditLog
from app.api.dependencies import get_current_user
from app.ai.registry import get_ai_provider
from app.ai.base import AIProvider
from app.agents.orchestrator import Orchestrator
from app.agents.contracts import PatientContext

router = APIRouter()


# ── Request / Response schemas ────────────────────────────────────────────────

class TriageOrchestrationRequest(BaseModel):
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


class AshaQueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    patient_context: Optional[dict[str, Any]] = None
    patient_id: Optional[str] = None
    locale: str = "gu"


class AuditEntry(BaseModel):
    timestamp: datetime
    patient_id: Optional[str]
    session_id: Optional[str]
    agent: str
    action: str
    reason: str
    confidence: float
    human_review_required: bool
    risk_level: Optional[str]

    model_config = {"from_attributes": True}


# ── Serialisation helpers ─────────────────────────────────────────────────────

def _serialise_audit_entry(entry) -> dict:
    return {
        "timestamp": entry.timestamp.isoformat() if hasattr(entry.timestamp, 'isoformat') else str(entry.timestamp),
        "patient_id": entry.patient_id,
        "session_id": entry.session_id,
        "agent": entry.agent.value if hasattr(entry.agent, 'value') else entry.agent,
        "action": entry.action.value if hasattr(entry.action, 'value') else entry.action,
        "input_summary": entry.input_summary,
        "output_summary": entry.output_summary,
        "reason": entry.reason,
        "confidence": entry.confidence,
        "human_review_required": entry.human_review_required,
        "risk_level": entry.risk_level,
    }


def _serialise_step(step) -> dict:
    return {
        "step": step.step,
        "agent": step.agent.value if hasattr(step.agent, 'value') else step.agent,
        "action": step.action,
        "input_summary": step.input_summary,
        "observation": step.observation,
        "elapsed_ms": step.elapsed_ms,
        "confidence": step.confidence,
    }


def _serialise_teleconsult(tc) -> dict | None:
    if not tc:
        return None
    return {
        "consult_id": tc.consult_id,
        "doctor_name": tc.doctor_name,
        "scheduled_at": tc.scheduled_at,
        "mode": tc.mode,
        "priority": tc.priority,
        "wait_mins": tc.wait_mins,
        "phc_name": tc.phc_name,
        "phc_phone": tc.phc_phone,
        "notes": tc.notes,
    }


def _serialise_stock(stock) -> dict | None:
    if not stock:
        return None
    return {
        "phc_id": stock.phc_id,
        "critical_items": [
            {"medicine": i.medicine_name, "status": i.status, "qty": i.quantity,
             "unit": i.unit, "days_remaining": i.days_remaining}
            for i in stock.critical_items
        ],
        "reorder_recommended": stock.reorder_recommended,
        "alternative_phc_id": stock.alternative_phc_id,
        "summary": stock.summary,
    }


def _serialise_followup(fu) -> dict | None:
    if not fu:
        return None
    return {
        "followup_id": fu.followup_id,
        "due_date": fu.due_date,
        "channel": fu.channel,
        "message_gu": fu.message_gu,
        "message_en": fu.message_en,
        "urgency": fu.urgency,
        "reason": fu.reason,
    }


def _serialise_emergency(emerg) -> dict | None:
    if not emerg:
        return None
    return {
        "escalation_id": emerg.escalation_id,
        "actions_taken": emerg.actions_taken,
        "asha_notified": emerg.asha_notified,
        "phc_alerted": emerg.phc_alerted,
        "nearest_phc": emerg.nearest_phc,
        "emergency_contact": emerg.emergency_contact,
        "instructions": emerg.instructions,
        "disclaimer": emerg.disclaimer,
    }


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/triage")
async def orchestrate_triage(
    body: TriageOrchestrationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Full patient triage pipeline via the agent orchestrator.

    Runs:
      1. VoiceTriageAgent   — symptom extraction
      2. SeverityAgent      — 4-level risk classification
      3. EmergencyAgent     — if RED risk
      4. TeleconsultAgent   — if YELLOW/ORANGE/RED
      5. StockAgent         — if URGENT/ORANGE
      6. FollowupAgent      — if chronic conditions or YELLOW+

    Returns structured result with WHY chain and audit trail.

    **DISCLAIMER**: Preliminary triage only — NOT a medical diagnosis.
    """
    patient_ctx = PatientContext(
        patient_id=body.patient_id,
        age=body.age,
        sex=body.sex,
        language=body.locale,
        chronic_conditions=body.chronic_conditions,
        phc_id=body.phc_id,
    )

    orchestrator = Orchestrator(ai_provider=ai_provider)
    result = await orchestrator.run_patient_triage(
        symptoms_raw=body.symptoms_raw,
        locale=body.locale,
        patient_context=patient_ctx,
        phc_id=body.phc_id,
        include_stock_check=body.include_stock_check,
        db=db,
    )

    audit_list = [_serialise_audit_entry(e) for e in result.audit_trail]
    steps_list = [_serialise_step(s) for s in result.agent_steps] if body.include_trace else []

    return {
        "session_id": result.session_id,
        "routing_decision": result.routing_decision.value,
        "risk_level": result.risk_level.value,

        # Core triage
        "symptoms": result.symptoms,
        "duration": result.duration,
        "warning_signs": result.warning_signs,
        "recommended_action": result.recommended_action,
        "recommendations": result.recommendations,
        "reasoning": result.reasoning,
        "requires_human_review": result.requires_human_review,
        "escalation_required": result.escalation_required,
        "disclaimer": result.disclaimer,

        # Downstream agent outputs
        "teleconsult": _serialise_teleconsult(result.teleconsult),
        "stock": _serialise_stock(result.stock),
        "followup": _serialise_followup(result.followup),
        "emergency": _serialise_emergency(result.emergency),

        # Explainability
        "why_chain": result.why_chain,
        "audit_trail": audit_list,
        "agent_steps": steps_list,

        # Meta
        "confidence": result.confidence,
        "ai_provider": result.ai_provider,
        "elapsed_ms": result.elapsed_ms,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/asha-query")
async def orchestrate_asha_query(
    body: AshaQueryRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    ASHA Assistant on-demand query endpoint.

    Called when an ASHA worker asks a question about a patient or protocol.
    Separate from the main triage pipeline.
    """
    orchestrator = Orchestrator(ai_provider=ai_provider)
    result = await orchestrator.run_asha_query(
        query=body.query,
        asha_worker_id=str(current_user.id),
        patient_context=body.patient_context,
        locale=body.locale,
        patient_id=body.patient_id,
        db=db,
    )
    return {
        "response": result.response,
        "action_items": result.action_items,
        "resources": result.resources,
        "requires_escalation": result.requires_escalation,
        "confidence": result.confidence,
        "audit": _serialise_audit_entry(result.audit_entry),
    }


@router.get("/audit")
async def get_audit_trail(
    session_id: Optional[str] = Query(None),
    patient_id: Optional[str] = Query(None),
    agent: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Query the agent audit trail.

    Filterable by session_id, patient_id, or agent name.
    Returns chronological list of every agent action with WHY explanations.

    Access: phc_staff and administrator only.
    """
    if current_user.role.value not in ("phc_staff", "administrator"):
        from fastapi import HTTPException
        raise HTTPException(status_code=403, detail="Insufficient permissions to view audit trail.")

    q = (
        select(AgentAuditLog)
        .order_by(AgentAuditLog.timestamp.desc())
        .limit(limit)
    )
    if session_id:
        q = q.where(AgentAuditLog.session_id == session_id)
    if patient_id:
        q = q.where(AgentAuditLog.patient_id == patient_id)
    if agent:
        q = q.where(AgentAuditLog.agent == agent)

    rows = (await db.execute(q)).scalars().all()
    return {
        "count": len(rows),
        "entries": [
            {
                "id": r.id,
                "timestamp": r.timestamp.isoformat(),
                "patient_id": r.patient_id,
                "session_id": r.session_id,
                "agent": r.agent,
                "action": r.action,
                "input_summary": r.input_summary,
                "output_summary": r.output_summary,
                "reason": r.reason,
                "confidence": r.confidence,
                "human_review_required": r.human_review_required,
                "risk_level": r.risk_level,
                "extra": r.extra,
            }
            for r in rows
        ],
    }
