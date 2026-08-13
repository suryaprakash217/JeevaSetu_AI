"""
Agent audit logger.

Writes every agent action to:
  1. Structured log (structlog / JSON) — always
  2. PostgreSQL audit table — when a db session is provided
  3. In-memory trail on OrchestrationState — always

PRIVACY:
  - Raw audio is NEVER stored
  - symptoms_raw is truncated to 500 chars in audit records
  - PII (names, phone numbers) is NOT included in audit payloads
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

import structlog

from app.agents.contracts import AuditEntry, AgentName, ActionType

logger = structlog.get_logger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _truncate(text: str, max_len: int = 500) -> str:
    if len(text) <= max_len:
        return text
    return text[:max_len] + "…[truncated]"


def build_audit_entry(
    *,
    agent: AgentName,
    action: ActionType,
    input_summary: str,
    output_summary: str,
    reason: str,
    confidence: float,
    human_review_required: bool,
    patient_id: str | None = None,
    session_id: str | None = None,
    risk_level: str | None = None,
    metadata: dict | None = None,
) -> AuditEntry:
    """Build and log an audit entry. Returns the entry for storing on state."""
    entry = AuditEntry(
        timestamp=_now(),
        patient_id=patient_id,
        session_id=session_id,
        agent=agent,
        action=action,
        input_summary=_truncate(input_summary),
        output_summary=_truncate(output_summary),
        reason=_truncate(reason),
        confidence=round(confidence, 4),
        human_review_required=human_review_required,
        risk_level=risk_level,
        metadata=metadata or {},
    )

    # Always emit structured log — never includes raw symptom text or PII
    logger.info(
        "agent.audit",
        agent=agent.value,
        action=action.value,
        patient_id=patient_id,
        session_id=session_id,
        risk_level=risk_level,
        confidence=entry.confidence,
        human_review_required=human_review_required,
        reason=entry.reason[:200],
        timestamp=entry.timestamp.isoformat(),
    )

    return entry


async def persist_audit_entry(
    entry: AuditEntry,
    db,  # AsyncSession — typed as Any to avoid circular import
) -> None:
    """Persist an audit entry to the agent_audit_logs table."""
    try:
        from app.models import AgentAuditLog  # imported here to avoid circular deps
        record = AgentAuditLog(
            id=str(uuid.uuid4()),
            patient_id=entry.patient_id,
            session_id=entry.session_id,
            agent=entry.agent.value,
            action=entry.action.value,
            input_summary=entry.input_summary,
            output_summary=entry.output_summary,
            reason=entry.reason,
            confidence=entry.confidence,
            human_review_required=entry.human_review_required,
            risk_level=entry.risk_level,
            extra=entry.metadata,
            timestamp=entry.timestamp,
        )
        db.add(record)
        # Flush without committing — the endpoint owns the transaction
        await db.flush()
    except Exception as exc:
        # Audit persistence failure must never crash the main flow
        logger.error("agent.audit.persist_failed", error=str(exc))
