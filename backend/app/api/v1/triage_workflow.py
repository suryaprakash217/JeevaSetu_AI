"""
Patient Triage Workflow endpoints.

Implements the complete patient triage pipeline as a typed REST API:

  POST /api/v1/triage-workflow/session      — open a new triage session
  POST /api/v1/triage-workflow/transcribe   — server-side STT (optional)
  POST /api/v1/triage-workflow/analyze      — run full agent pipeline
  GET  /api/v1/triage-workflow/{session_id} — retrieve a completed result

Flow:
  1. POST /session   → returns session_id
  2. (optional) POST /transcribe with audio → returns transcript
  3. POST /analyze with symptoms_raw → runs orchestrator → returns TriageResult
  4. GET /{session_id} → retrieve persisted result

SAFETY:
  - No field named 'diagnosis' in any response
  - disclaimer is ALWAYS hard-coded — never LLM-generated
  - requires_human_review enforced by code, not AI
  - Every agent action creates an immutable audit entry
"""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File, Form
from fastapi import status as http_status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import User, TriageSession, AgentAuditLog
from app.schemas import (
    TriageSessionCreate, TriageSessionOut,
    TriageAnalyzeRequest, TriageResult,
    TeleconsultResult, FollowUpResult, EmergencyResult,
    TranscribeResponse,
)
from app.api.dependencies import get_current_user
from app.ai.registry import get_ai_provider
from app.ai.base import AIProvider
from app.agents.orchestrator import Orchestrator
from app.agents.contracts import PatientContext, get_disclaimer
from app.voice.stt import get_stt_provider

logger = structlog.get_logger(__name__)

router = APIRouter()

# In-memory session store for open (pre-analyze) sessions.
# In production this would be Redis with a short TTL.
_open_sessions: dict[str, dict[str, Any]] = {}

ANALYZE_TIMEOUT_SECS = 60   # Hard timeout for the full orchestration pipeline


# ── Safety validator ──────────────────────────────────────────────────────────

def _validate_triage_output(result_data: dict[str, Any]) -> None:
    """
    JSON-schema safety validation before reaching the frontend.

    Raises ValueError if any forbidden field is present or required fields missing.
    This is the final safety gate — runs after the orchestrator returns.
    """
    if "diagnosis" in result_data:
        raise ValueError("SAFETY VIOLATION: 'diagnosis' field must never appear in triage output.")
    if not result_data.get("disclaimer"):
        raise ValueError("SAFETY VIOLATION: disclaimer is mandatory and must not be empty.")
    risk = result_data.get("risk_level", "")
    if risk not in ("green", "yellow", "orange", "red"):
        raise ValueError(f"SAFETY VIOLATION: invalid risk_level '{risk}'.")
    if risk != "green" and not result_data.get("requires_human_review"):
        raise ValueError("SAFETY VIOLATION: requires_human_review must be True for non-green risk.")


# ── Serialisation helpers ─────────────────────────────────────────────────────

def _build_teleconsult(tc) -> Optional[TeleconsultResult]:
    if not tc:
        return None
    return TeleconsultResult(
        consult_id=tc.consult_id,
        doctor_name=tc.doctor_name,
        scheduled_at=tc.scheduled_at,
        mode=tc.mode,
        priority=tc.priority,
        wait_mins=tc.wait_mins,
        phc_name=tc.phc_name,
        phc_phone=tc.phc_phone,
        notes=tc.notes,
    )


def _build_followup(fu) -> Optional[FollowUpResult]:
    if not fu:
        return None
    return FollowUpResult(
        followup_id=fu.followup_id,
        due_date=fu.due_date,
        channel=fu.channel,
        message_gu=fu.message_gu,
        message_en=fu.message_en,
        urgency=fu.urgency,
        reason=fu.reason,
    )


def _build_emergency(emerg) -> Optional[EmergencyResult]:
    if not emerg:
        return None
    return EmergencyResult(
        escalation_id=emerg.escalation_id,
        actions_taken=emerg.actions_taken,
        asha_notified=emerg.asha_notified,
        phc_alerted=emerg.phc_alerted,
        nearest_phc=emerg.nearest_phc,
        emergency_contact=emerg.emergency_contact,
        instructions=emerg.instructions,
        disclaimer=emerg.disclaimer,
    )


def _orchestration_result_to_triage_result(
    result,
    session_id_override: str | None = None,
    trace: list | None = None,
) -> dict[str, Any]:
    """Convert OrchestrationResult → TriageResult dict for JSON schema validation."""
    session_id = session_id_override or result.session_id
    return {
        "session_id": session_id,
        "status": "complete",
        "risk_level": result.risk_level.value,
        "routing_decision": result.routing_decision.value,
        "symptoms": result.symptoms,
        "duration": result.duration,
        "warning_signs": result.warning_signs,
        "recommended_action": result.recommended_action,
        "recommendations": result.recommendations,
        "reasoning": result.reasoning,
        "requires_human_review": result.requires_human_review,
        "escalation_required": result.escalation_required,
        "disclaimer": result.disclaimer,
        "teleconsult": _build_teleconsult(result.teleconsult).model_dump() if result.teleconsult else None,
        "followup": _build_followup(result.followup).model_dump() if result.followup else None,
        "emergency": _build_emergency(result.emergency).model_dump() if result.emergency else None,
        "confidence": result.confidence,
        "source": result.ai_provider if hasattr(result, "ai_provider") else "rule_based",
        "ai_provider": result.ai_provider,
        "why_chain": result.why_chain,
        "symptoms_structured": None,
        "agent_trace": trace or [],
        "elapsed_ms": result.elapsed_ms,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/session", response_model=TriageSessionOut, status_code=http_status.HTTP_201_CREATED)
async def create_triage_session(
    body: TriageSessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Open a new triage session.

    Returns a session_id which must be passed to /analyze.
    This step allows the frontend to immediately get a session_id
    before voice recording begins — enabling real-time updates.
    """
    session_id = f"ts-{uuid.uuid4().hex[:14]}"
    now = datetime.now(timezone.utc)

    # Cache session metadata for the analyze step
    _open_sessions[session_id] = {
        "patient_id": body.patient_id,
        "locale": body.locale,
        "age": body.age,
        "sex": body.sex,
        "chronic_conditions": body.chronic_conditions,
        "phc_id": body.phc_id,
        "created_at": now.isoformat(),
        "user_id": current_user.id,
    }

    logger.info("triage.session.created", session_id=session_id, locale=body.locale)

    return TriageSessionOut(
        session_id=session_id,
        patient_id=body.patient_id,
        locale=body.locale,
        status="open",
        created_at=now,
    )


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio_for_session(
    audio: UploadFile = File(...),
    session_id: str = Form(...),
    language: str = Form("gu-IN"),
    current_user: User = Depends(get_current_user),
):
    """
    Server-side STT for a triage session (optional — browser STT is preferred).

    Returns transcript that should be passed to POST /analyze as symptoms_raw.
    Raw audio is NEVER stored — only the text transcript is returned.
    """
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty audio file")
    if len(data) > 10 * 1024 * 1024:   # 10 MB limit
        raise HTTPException(status_code=413, detail="Audio file too large — max 10 MB")

    provider = get_stt_provider()
    result = await provider.transcribe(data, language_code=language)

    logger.info(
        "triage.transcribe.ok",
        session_id=session_id,
        language=language,
        transcript_len=len(result.get("transcript", "")),
    )
    # Raw audio is discarded here — never stored
    return TranscribeResponse(**result)


@router.post("/analyze", response_model=TriageResult, status_code=http_status.HTTP_201_CREATED)
async def analyze_triage(
    body: TriageAnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Run the full AI triage pipeline on submitted symptoms.

    Executes the deterministic agent orchestrator:
      1. VoiceTriageAgent   — symptom extraction
      2. SeverityAgent      — 4-level risk classification
      3. EmergencyAgent     — if RED risk
      4. TeleconsultAgent   — if YELLOW/ORANGE/RED
      5. StockAgent         — if URGENT/ORANGE
      6. FollowupAgent      — if chronic conditions or YELLOW+

    Output is JSON-schema validated before being returned.

    **DISCLAIMER**: Preliminary triage only — NOT a medical diagnosis.
    **SAFETY**: AI output validated before reaching the frontend.
    """
    # Merge session metadata with request body (session_id from /session step is optional)
    cached = _open_sessions.pop(body.session_id, {})
    patient_id = body.patient_id or cached.get("patient_id")
    locale = body.locale or cached.get("locale", "gu")
    chronic = body.chronic_conditions or cached.get("chronic_conditions", [])
    phc_id = body.phc_id or cached.get("phc_id", "phc-1")

    patient_ctx = PatientContext(
        patient_id=patient_id,
        age=body.age or cached.get("age"),
        sex=body.sex or cached.get("sex"),
        language=locale,
        chronic_conditions=chronic,
        phc_id=phc_id,
    )

    orchestrator = Orchestrator(ai_provider=ai_provider)

    try:
        result = await asyncio.wait_for(
            orchestrator.run_patient_triage(
                symptoms_raw=body.symptoms_raw,
                locale=locale,
                patient_context=patient_ctx,
                phc_id=phc_id,
                include_stock_check=body.include_stock_check,
                db=db,
            ),
            timeout=ANALYZE_TIMEOUT_SECS,
        )
    except asyncio.TimeoutError:
        logger.error("triage.analyze.timeout", session_id=body.session_id)
        raise HTTPException(
            status_code=http_status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Triage analysis timed out — please retry.",
        )
    except Exception as exc:
        logger.error("triage.analyze.error", error=str(exc), exc_info=True)
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Triage analysis failed — please retry.",
        )

    trace = (
        [{"step": s.step, "agent": s.agent.value if hasattr(s.agent, "value") else s.agent,
          "action": s.action, "elapsed_ms": s.elapsed_ms}
         for s in result.agent_steps]
        if body.include_trace else []
    )

    result_dict = _orchestration_result_to_triage_result(result, body.session_id, trace)

    # ── Safety gate: JSON-schema validate before returning ────────────────────
    try:
        _validate_triage_output(result_dict)
    except ValueError as exc:
        logger.critical("triage.safety_violation", error=str(exc))
        raise HTTPException(status_code=500, detail=str(exc))

    logger.info(
        "triage.analyze.complete",
        session_id=body.session_id,
        risk=result_dict["risk_level"],
        routing=result_dict["routing_decision"],
        elapsed_ms=result_dict["elapsed_ms"],
    )

    return TriageResult(**result_dict)


@router.get("/{session_id}", response_model=TriageResult)
async def get_triage_result(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Retrieve a completed triage result by session_id.

    Looks up the AgentAuditLog entries for this session to reconstruct
    the result. Returns 404 if the session does not exist.
    """
    from sqlalchemy import select as sql_select
    rows = (
        await db.execute(
            sql_select(AgentAuditLog)
            .where(AgentAuditLog.session_id == session_id)
            .order_by(AgentAuditLog.timestamp)
        )
    ).scalars().all()

    if not rows:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Triage session '{session_id}' not found.",
        )

    # Reconstruct a lightweight TriageResult from audit trail
    severity_row = next(
        (r for r in rows if r.action == "severity_classified"), None
    )
    disclaimer = get_disclaimer("en")
    risk_level = severity_row.risk_level if severity_row else "yellow"
    requires_review = risk_level != "green"

    return TriageResult(
        session_id=session_id,
        status="complete",
        risk_level=risk_level or "yellow",
        routing_decision="consult",
        symptoms=[],
        duration=None,
        warning_signs=[],
        recommended_action="Please consult a qualified healthcare professional.",
        recommendations=[],
        reasoning=[r.reason for r in rows],
        requires_human_review=requires_review,
        escalation_required=risk_level == "red",
        disclaimer=disclaimer,
        teleconsult=None,
        followup=None,
        emergency=None,
        confidence=severity_row.confidence if severity_row else 0.0,
        source="rule_based",
        ai_provider="rule_based",
        why_chain=[r.reason for r in rows],
        symptoms_structured=None,
        agent_trace=None,
        elapsed_ms=0,
        created_at=rows[0].timestamp if rows else datetime.now(timezone.utc),
    )
