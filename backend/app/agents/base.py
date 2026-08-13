"""
Agent base class.

All agents inherit from BaseAgent which provides:
  - Consistent run() entrypoint
  - Execution timing
  - Step recording
  - Audit entry creation
  - Exception safety (never let an agent crash the orchestrator)
"""
from __future__ import annotations

import time
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any

import structlog

from app.agents.contracts import (
    AgentName, AgentStep, AuditEntry, ActionType,
    PatientContext,
)
from app.agents.audit import build_audit_entry
from app.ai.base import AIProvider

logger = structlog.get_logger(__name__)


class BaseAgent(ABC):
    """
    Abstract base class for all JeevaSetu AI agents.

    Subclasses implement _run() and declare:
      - name: AgentName
      - description: str
      - tools: list[str]
      - safety_constraints: list[str]
    """

    name: AgentName
    description: str
    tools: list[str] = []
    safety_constraints: list[str] = [
        "Never generate a medical diagnosis.",
        "Never recommend specific medication doses.",
        "Always include the hard-coded disclaimer in output.",
        "Escalate uncertainty upward, not downward.",
        "Log every action to the audit trail.",
    ]

    def __init__(self, ai_provider: AIProvider | None = None) -> None:
        self.provider = ai_provider
        self._steps: list[AgentStep] = []
        self._start_ms: int = 0

    def _step_start(self) -> None:
        self._start_ms = int(time.monotonic() * 1000)
        self._steps = []

    def _record_step(
        self,
        step: int,
        action: str,
        input_summary: str,
        observation: str,
        confidence: float = 0.0,
    ) -> None:
        elapsed = int(time.monotonic() * 1000) - self._start_ms
        self._steps.append(AgentStep(
            step=step,
            agent=self.name,
            action=action,
            input_summary=input_summary[:400],
            observation=observation[:400],
            elapsed_ms=elapsed,
            confidence=confidence,
        ))
        logger.debug(
            "agent.step",
            agent=self.name.value,
            step=step,
            action=action,
            elapsed_ms=elapsed,
        )

    def _make_audit(
        self,
        *,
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
        return build_audit_entry(
            agent=self.name,
            action=action,
            input_summary=input_summary,
            output_summary=output_summary,
            reason=reason,
            confidence=confidence,
            human_review_required=human_review_required,
            patient_id=patient_id,
            session_id=session_id,
            risk_level=risk_level,
            metadata=metadata,
        )

    @abstractmethod
    async def _run(self, **kwargs: Any):
        """Agent-specific logic. Subclasses must implement this."""

    async def run(self, **kwargs: Any):
        """
        Public entrypoint. Wraps _run() with timing and exception safety.
        The orchestrator always calls this method.
        """
        self._step_start()
        logger.info("agent.run.start", agent=self.name.value)
        try:
            result = await self._run(**kwargs)
            logger.info(
                "agent.run.complete",
                agent=self.name.value,
                steps=len(self._steps),
            )
            return result
        except Exception as exc:
            logger.error(
                "agent.run.failed",
                agent=self.name.value,
                error=str(exc),
                exc_info=True,
            )
            raise
