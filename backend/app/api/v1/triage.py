"""
Triage endpoints — core AI triage flow.

POST /api/v1/triage/      — submit symptoms, run agent, return structured result
GET  /api/v1/triage/history — recent sessions for current user / a patient
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models import User, TriageSession
from app.schemas import TriageRequest, TriageResponse
from app.api.dependencies import get_current_user
from app.ai.registry import get_ai_provider
from app.ai.base import AIProvider
from app.ai.agents.triage_agent import run_triage_agent

router = APIRouter()


@router.post("/", response_model=TriageResponse, status_code=201)
async def create_triage(
    body: TriageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Run the AI triage agent on submitted symptoms.

    Returns a 4-level risk classification:
      green | yellow | orange | red

    **Disclaimer**: Preliminary triage only — NOT a medical diagnosis.
    """
    output = await run_triage_agent(
        symptoms_raw=body.symptoms_raw,
        locale=body.locale,
        provider=ai_provider,
    )

    # Persist triage session to database
    # Store legacy severity field as risk_level value for DB compat
    session = TriageSession(
        patient_id=body.patient_id,
        created_by_id=current_user.id,
        symptoms_raw=body.symptoms_raw,
        symptoms_structured=output.symptoms_structured,
        severity=output.risk_level,                      # DB column still named severity
        rationale=" | ".join(output.reasoning),
        recommendations=output.recommendations,
        disclaimer=output.disclaimer,
        escalation_required=output.escalation_required,
        language_used=body.locale,
        agent_trace=output.agent_trace if body.include_trace else None,
        ai_provider=output.ai_provider,
    )
    db.add(session)
    await db.flush()

    return TriageResponse(
        session_id=session.id,
        risk_level=output.risk_level,
        symptoms=output.symptoms,
        duration=output.duration,
        warning_signs=output.warning_signs,
        recommended_action=output.recommended_action,
        recommendations=output.recommendations,
        reasoning=output.reasoning,
        requires_human_review=output.requires_human_review,
        escalation_required=output.escalation_required,
        disclaimer=output.disclaimer,
        confidence=output.confidence,
        source=output.source,
        ai_provider=output.ai_provider,
        symptoms_structured=output.symptoms_structured,
        agent_trace=output.agent_trace if body.include_trace else None,
        created_at=datetime.now(timezone.utc),
    )


@router.get("/history")
async def triage_history(
    limit: int = 20,
    patient_id: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return recent triage sessions for the current user or a specific patient."""
    q = select(TriageSession).order_by(TriageSession.created_at.desc()).limit(min(limit, 100))
    if patient_id:
        q = q.where(TriageSession.patient_id == patient_id)
    else:
        q = q.where(TriageSession.created_by_id == current_user.id)

    rows = (await db.execute(q)).scalars().all()
    return [
        {
            "id": r.id,
            "risk_level": r.severity,          # renamed in API output
            "symptoms_raw": r.symptoms_raw,
            "escalation_required": r.escalation_required,
            "created_at": r.created_at,
            "ai_provider": r.ai_provider,
        }
        for r in rows
    ]
