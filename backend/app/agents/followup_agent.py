"""
Agent 5: Patient Follow-up Agent

Responsibility: Schedule follow-up reminders for chronic patients after triage.
Generates personalised messages in Gujarati and English.

Tools:
  - followup_scheduler (determines when and how)
  - message_generator (IBM Granite for Gujarati text)
  - channel_selector (sms | whatsapp | call based on patient preference)

Safety:
  - Messages are reminders only — never include clinical instructions
  - No medicine names or dosages in messages
  - Messages reviewed by ASHA worker before delivery in production
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta
from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    FollowupInput, FollowupOutput, PatientContext,
)
from app.ai.base import AIMessage
from app.ai.prompts import FOLLOWUP_MESSAGE_PROMPT

logger = structlog.get_logger(__name__)


def _urgency_for(risk: RiskLevel) -> tuple[str, int]:
    """Return (urgency_label, days_until_followup)."""
    return {
        RiskLevel.RED:    ("urgent", 1),
        RiskLevel.ORANGE: ("priority", 2),
        RiskLevel.YELLOW: ("routine", 3),
        RiskLevel.GREEN:  ("routine", 7),
    }[risk]


def _default_messages(condition: str, urgency: str) -> tuple[str, str]:
    """Hard-coded fallback messages when LLM is unavailable."""
    if urgency == "urgent":
        return (
            f"નમસ્તે! તમારી તાજેતરની તપાસ પછી, {condition} ના કારણે ઝડપથી ડૉક્ટરની મુલાકાત લો.",
            f"Hello! After your recent check, please visit a doctor urgently for {condition}.",
        )
    elif urgency == "priority":
        return (
            f"નમસ્તે! {condition} ના કારણે 2 દિવસ ની અંદર PHC ની મુલાકાત લો.",
            f"Hello! Please visit the PHC within 2 days for {condition}.",
        )
    else:
        return (
            f"નમસ્તે! {condition} ના કારણે 7 દિવસ ની અંદર ASHA કાર્યકર ને મળો.",
            f"Hello! Please meet your ASHA worker within 7 days regarding {condition}.",
        )


class FollowupAgent(BaseAgent):
    name = AgentName.FOLLOWUP
    description = "Schedules personalised follow-up reminders for chronic patients."
    tools = ["followup_scheduler", "message_generator", "channel_selector"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Follow-up messages contain NO clinical instructions or medicine names.",
        "Messages must be warm and respectful in tone.",
        "ASHA worker reviews messages before delivery in production.",
    ]

    async def _run(
        self,
        *,
        input_data: FollowupInput,
        db=None,
    ) -> FollowupOutput:

        sev = input_data.severity_output
        ctx = input_data.patient_context
        chronic = input_data.chronic_conditions or (ctx.chronic_conditions if ctx else [])
        risk = sev.risk_level

        # ── Step 1: Determine urgency and due date ────────────────────────────
        urgency, days = _urgency_for(risk)
        due_date = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()
        condition_str = ", ".join(chronic) if chronic else "general health monitoring"
        self._record_step(1, "schedule_followup",
                          f"risk={risk.value}, chronic={chronic}",
                          f"urgency={urgency}, due_date={due_date}", 0.9)

        # ── Step 2: Select channel ─────────────────────────────────────────────
        # Priority: WhatsApp > SMS > Call (based on connectivity / preference)
        channel = "whatsapp" if chronic else "sms"
        self._record_step(2, "select_channel",
                          f"chronic={bool(chronic)}",
                          f"channel={channel}", 0.85)

        # ── Step 3: Generate message ──────────────────────────────────────────
        msg_gu, msg_en = _default_messages(condition_str, urgency)

        if self.provider is not None:
            try:
                messages = [
                    AIMessage(role="user", content=FOLLOWUP_MESSAGE_PROMPT.format(
                        condition=condition_str,
                    )),
                ]
                result = await self.provider.complete_json(messages, temperature=0.3)
                if result.get("message_gu") and result.get("message_en"):
                    msg_gu = result["message_gu"]
                    msg_en = result["message_en"]
                self._record_step(3, "generate_message_llm",
                                  f"condition={condition_str}",
                                  f"msg_len_gu={len(msg_gu)}", 0.80)
            except Exception as exc:
                logger.warning("followup_agent.llm_failed", error=str(exc))
                self._record_step(3, "generate_message_fallback",
                                  "LLM failed", f"using default: {exc}", 0.0)
        else:
            self._record_step(3, "generate_message_fallback",
                              "no provider", "using hard-coded message", 0.0)

        reason = (
            f"Patient has {len(chronic)} chronic condition(s). "
            f"Risk level {risk.value} → {urgency} follow-up in {days} day(s)."
        )

        followup_id = f"fu-{uuid.uuid4().hex[:8]}"

        # ── Step 4: Persist follow-up reminder to DB ──────────────────────────
        if db is not None and ctx and ctx.patient_id:
            try:
                from app.models import FollowupReminder
                from datetime import datetime as _dt
                record = FollowupReminder(
                    id=followup_id,
                    patient_id=ctx.patient_id,
                    due_date=_dt.fromisoformat(due_date),
                    channel=channel,
                    message_gu=msg_gu,
                    message_en=msg_en,
                    condition=condition_str,
                )
                db.add(record)
                await db.flush()
                self._record_step(4, "persist_followup",
                                  f"patient_id={ctx.patient_id}",
                                  f"id={followup_id} persisted to DB", 0.95)
            except Exception as exc:
                logger.warning("followup_agent.db_persist_failed", error=str(exc))
                self._record_step(4, "persist_followup",
                                  f"patient_id={ctx.patient_id}",
                                  f"DB write failed: {exc}", 0.0)

        audit = self._make_audit(
            action=ActionType.FOLLOWUP_SCHEDULED,
            input_summary=f"patient_id={ctx.patient_id if ctx else None}, conditions={chronic}",
            output_summary=f"urgency={urgency}, due={due_date}, channel={channel}",
            reason=reason,
            confidence=0.88,
            human_review_required=urgency == "urgent",
            patient_id=ctx.patient_id if ctx else None,
            session_id=input_data.session_id,
            risk_level=risk.value,
            metadata={"channel": channel, "days": days},
        )

        return FollowupOutput(
            followup_id=followup_id,
            due_date=due_date,
            channel=channel,
            message_gu=msg_gu,
            message_en=msg_en,
            urgency=urgency,
            reason=reason,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
