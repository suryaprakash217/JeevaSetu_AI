"""
JeevaSetu AI — Agent Orchestrator

The orchestrator is a deterministic state machine that:
  1. Accepts raw patient input
  2. Routes through agents in a strict, documented sequence
  3. Never lets agents call each other directly
  4. Builds a WHY chain explaining every decision
  5. Returns a fully audited OrchestrationResult

Routing logic (not arbitrary — every edge is documented):

  Patient voice input
         │
         ▼
  [1] VoiceTriageAgent          — symptom extraction
         │
         ▼
  [2] SeverityAgent             — 4-level classification → routing decision
         │
    ┌────┴────────────────┐
    │    RoutingDecision   │
    ├─ ROUTINE  ──────────┼──→ [5] FollowupAgent (if chronic conditions)
    ├─ CONSULT  ──────────┼──→ [3] TeleconsultAgent → [5] FollowupAgent
    ├─ URGENT   ──────────┼──→ [3] TeleconsultAgent → [4] StockAgent → [5] FollowupAgent
    └─ EMERGENCY ─────────┴──→ [7] EmergencyAgent → [3] TeleconsultAgent (immediate)
                                                  → [5] FollowupAgent (post-emergency)

  [6] AshaAssistantAgent is invoked on-demand (separate endpoint), not in the main flow.

WHY chain example:
  → Symptoms extracted: fever (3 days), body ache, loss of appetite
  → Rule-based classifier: YELLOW (confidence 75%)
  → IBM Granite: YELLOW (confidence 82%)
  → Conservative merge: YELLOW retained
  → Routing: CONSULT (YELLOW → schedule teleconsultation within 24-48h)
  → Teleconsult: Dr. Mihir Shah, PHC Vagad, wait ~45 mins, mode=video
  → Follow-up: scheduled in 3 days via WhatsApp
  → Human review required: Yes (YELLOW and above)
"""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any

import structlog

from app.agents.contracts import (
    ActionType, AgentName, OrchestrationResult, OrchestrationState,
    PatientContext, RiskLevel, RoutingDecision,
    VoiceTriageInput, SeverityInput, TeleconsultInput,
    StockInput, FollowupInput, EmergencyInput,
    get_disclaimer,
)
from app.agents.audit import build_audit_entry, persist_audit_entry
from app.agents.voice_triage_agent import VoiceTriageAgent
from app.agents.severity_agent import SeverityAgent
from app.agents.teleconsult_agent import TeleconsultAgent
from app.agents.stock_agent import StockAgent
from app.agents.followup_agent import FollowupAgent
from app.agents.asha_assistant_agent import AshaAssistantAgent
from app.agents.emergency_agent import EmergencyAgent
from app.ai.base import AIProvider
from app.api.websocket.triage_ws import broadcast_triage

logger = structlog.get_logger(__name__)


class Orchestrator:
    """
    Deterministic agent orchestrator.

    Agents are never instantiated directly by callers.
    All routing decisions are recorded in the WHY chain.
    All agent outputs are accumulated in OrchestrationState.
    """

    def __init__(self, ai_provider: AIProvider | None = None) -> None:
        self.provider = ai_provider
        # Instantiate agents — provider injected at construction time
        self._voice   = VoiceTriageAgent(ai_provider)
        self._severity = SeverityAgent(ai_provider)
        self._teleconsult = TeleconsultAgent(ai_provider)
        self._stock   = StockAgent(ai_provider)
        self._followup = FollowupAgent(ai_provider)
        self._asha    = AshaAssistantAgent(ai_provider)
        self._emergency = EmergencyAgent(ai_provider)

    # ── Public entrypoints ────────────────────────────────────────────────────

    async def run_patient_triage(
        self,
        *,
        symptoms_raw: str,
        locale: str = "gu",
        patient_context: PatientContext | None = None,
        phc_id: str = "phc-1",
        include_stock_check: bool = True,
        db=None,
    ) -> OrchestrationResult:
        """
        Main patient triage flow.
        Runs VoiceTriage → Severity → (Emergency | Teleconsult) → Stock → Followup
        in a deterministic sequence.
        """
        start_ms = int(time.monotonic() * 1000)
        session_id = f"orch-{uuid.uuid4().hex[:12]}"
        locale = locale if locale in ("gu", "hi", "en") else "gu"

        state = OrchestrationState(
            session_id=session_id,
            patient_context=patient_context,
            locale=locale,
            raw_input=symptoms_raw,
        )

        logger.info("orchestrator.start", session_id=session_id, locale=locale)

        try:
            # ── Phase 1: Voice Triage ─────────────────────────────────────────
            state = await self._phase_voice_triage(state)

            # ── Phase 2: Severity Classification ──────────────────────────────
            state = await self._phase_severity(state)

            # ── Phase 3: Route by decision ────────────────────────────────────
            routing = state.routing_decision
            self._why(state, f"Routing decision: {routing.value.upper()} based on "
                     f"risk level {state.severity_output.risk_level.value.upper()}")

            if routing == RoutingDecision.EMERGENCY:
                state = await self._phase_emergency(state)
                state = await self._phase_teleconsult(state)   # Immediate consult for emergency

            elif routing in (RoutingDecision.CONSULT, RoutingDecision.URGENT):
                state = await self._phase_teleconsult(state)
                if routing == RoutingDecision.URGENT and include_stock_check:
                    state = await self._phase_stock(state, phc_id)

            # ── Phase 4: Follow-up (always, if patient has chronic conditions or YELLOW+) ──
            sev_out = state.severity_output
            has_chronic = bool(
                patient_context and patient_context.chronic_conditions
            )
            should_followup = (
                has_chronic
                or sev_out.risk_level in (RiskLevel.YELLOW, RiskLevel.ORANGE, RiskLevel.RED)
            )
            if should_followup:
                state = await self._phase_followup(state)

            # ── Phase 5: Flag human review ────────────────────────────────────
            if sev_out.requires_human_review:
                await self._flag_human_review(state, db)

            state.is_complete = True
            state.completed_at = datetime.now(timezone.utc)

        except Exception as exc:
            logger.error("orchestrator.failed", session_id=session_id, error=str(exc), exc_info=True)
            state.error = str(exc)
            state.is_complete = True
            state.completed_at = datetime.now(timezone.utc)

        # Persist audit trail to DB
        if db is not None:
            for entry in state.audit_trail:
                await persist_audit_entry(entry, db)

        # Broadcast to WebSocket command center
        try:
            if state.severity_output:
                await broadcast_triage({
                    "session_id": session_id,
                    "risk_level": state.severity_output.risk_level.value,
                    "escalation_required": state.severity_output.escalation_required,
                    "patient_id": patient_context.patient_id if patient_context else None,
                    "routing": state.routing_decision.value if state.routing_decision else None,
                })
        except Exception:
            pass  # WS broadcast failure must not block the response

        elapsed_ms = int(time.monotonic() * 1000) - start_ms
        logger.info(
            "orchestrator.complete",
            session_id=session_id,
            elapsed_ms=elapsed_ms,
            risk=state.severity_output.risk_level.value if state.severity_output else "unknown",
            routing=state.routing_decision.value if state.routing_decision else "unknown",
        )

        return self._build_result(state, elapsed_ms)

    async def run_asha_query(
        self,
        *,
        query: str,
        asha_worker_id: str,
        patient_context: dict[str, Any] | None = None,
        locale: str = "gu",
        patient_id: str | None = None,
        db=None,
    ):
        """ASHA Assistant on-demand — separate from the triage pipeline."""
        from app.agents.contracts import AshaAssistantInput
        input_data = AshaAssistantInput(
            query=query,
            context=patient_context or {},
            asha_worker_id=asha_worker_id,
            patient_id=patient_id,
            locale=locale,
        )
        result = await self._asha.run(input_data=input_data, db=db)
        if db is not None:
            await persist_audit_entry(result.audit_entry, db)
        return result

    # ── Private phases ─────────────────────────────────────────────────────────

    async def _phase_voice_triage(self, state: OrchestrationState) -> OrchestrationState:
        self._why(state, "Phase 1: VoiceTriageAgent — extracting structured symptoms from input")
        input_data = VoiceTriageInput(
            symptoms_raw=state.raw_input,
            locale=state.locale,
            patient_context=state.patient_context,
        )
        triage_out = await self._voice.run(input_data=input_data)
        state.triage_output = triage_out
        state.audit_trail.append(triage_out.audit_entry)
        state.agent_steps.extend(triage_out.agent_steps)
        self._why(state,
            f"Extraction complete: symptoms={triage_out.symptoms}, "
            f"duration={triage_out.duration}, "
            f"warning_signs={triage_out.warning_signs}"
        )
        return state

    async def _phase_severity(self, state: OrchestrationState) -> OrchestrationState:
        self._why(state, "Phase 2: SeverityAgent — classifying risk level from extracted symptoms")
        input_data = SeverityInput(
            triage_output=state.triage_output,
            patient_context=state.patient_context,
            session_id=state.session_id,
        )
        sev_out = await self._severity.run(input_data=input_data)
        state.severity_output = sev_out
        state.routing_decision = sev_out.routing_decision
        state.audit_trail.append(sev_out.audit_entry)
        state.agent_steps.extend(sev_out.agent_steps)
        # Add reasoning to WHY chain
        for reason in sev_out.reasoning:
            self._why(state, reason)
        self._why(state,
            f"Risk classified: {sev_out.risk_level.value.upper()} "
            f"(confidence {sev_out.confidence:.0%}, source={sev_out.source})"
        )
        return state

    async def _phase_emergency(self, state: OrchestrationState) -> OrchestrationState:
        self._why(state, "Phase 3a: EmergencyAgent — RED risk requires immediate escalation")
        input_data = EmergencyInput(
            severity_output=state.severity_output,
            patient_context=state.patient_context,
            session_id=state.session_id,
        )
        emerg_out = await self._emergency.run(input_data=input_data, db=None)
        state.emergency_output = emerg_out
        state.audit_trail.append(emerg_out.audit_entry)
        state.agent_steps.extend(emerg_out.agent_steps)
        self._why(state,
            f"Emergency escalated: id={emerg_out.escalation_id}, "
            f"asha_notified={emerg_out.asha_notified}, "
            f"phc_alerted={emerg_out.phc_alerted}"
        )
        return state

    async def _phase_teleconsult(self, state: OrchestrationState) -> OrchestrationState:
        label = "3b" if state.emergency_output else "3"
        self._why(state, f"Phase {label}: TeleconsultAgent — scheduling consultation")
        input_data = TeleconsultInput(
            severity_output=state.severity_output,
            patient_context=state.patient_context,
            session_id=state.session_id,
        )
        consult_out = await self._teleconsult.run(input_data=input_data, db=None)
        state.teleconsult_output = consult_out
        state.audit_trail.append(consult_out.audit_entry)
        state.agent_steps.extend(consult_out.agent_steps)
        self._why(state,
            f"Consultation scheduled: priority={consult_out.priority}, "
            f"wait={consult_out.wait_mins}m, "
            f"doctor={consult_out.doctor_name or 'TBD'}"
        )
        return state

    async def _phase_stock(
        self, state: OrchestrationState, phc_id: str
    ) -> OrchestrationState:
        self._why(state, "Phase 4: StockAgent — checking medicine availability at PHC")
        input_data = StockInput(
            severity_output=state.severity_output,
            phc_id=phc_id,
            symptoms=state.triage_output.symptoms if state.triage_output else [],
            session_id=state.session_id,
        )
        stock_out = await self._stock.run(input_data=input_data, db=None)
        state.stock_output = stock_out
        state.audit_trail.append(stock_out.audit_entry)
        state.agent_steps.extend(stock_out.agent_steps)
        self._why(state,
            f"Stock checked: critical_items={len(stock_out.critical_items)}, "
            f"reorder={stock_out.reorder_recommended}"
        )
        return state

    async def _phase_followup(self, state: OrchestrationState) -> OrchestrationState:
        self._why(state, "Phase 5: FollowupAgent — scheduling patient follow-up reminder")
        ctx = state.patient_context
        chronic = ctx.chronic_conditions if ctx else []
        input_data = FollowupInput(
            patient_context=ctx or PatientContext(patient_id=None),
            severity_output=state.severity_output,
            session_id=state.session_id,
            chronic_conditions=chronic,
        )
        followup_out = await self._followup.run(input_data=input_data, db=None)
        state.followup_output = followup_out
        state.audit_trail.append(followup_out.audit_entry)
        state.agent_steps.extend(followup_out.agent_steps)
        self._why(state,
            f"Follow-up scheduled: urgency={followup_out.urgency}, "
            f"due={followup_out.due_date[:10]}, channel={followup_out.channel}"
        )
        return state

    async def _flag_human_review(
        self, state: OrchestrationState, db
    ) -> None:
        entry = build_audit_entry(
            agent=AgentName.ORCHESTRATOR,
            action=ActionType.HUMAN_REVIEW_FLAGGED,
            input_summary=f"session={state.session_id}",
            output_summary=f"risk={state.severity_output.risk_level.value}",
            reason=(
                f"Risk level {state.severity_output.risk_level.value.upper()} "
                "requires review by qualified ASHA worker or PHC clinician."
            ),
            confidence=1.0,   # Hard rule — always flag non-green
            human_review_required=True,
            patient_id=state.patient_context.patient_id if state.patient_context else None,
            session_id=state.session_id,
            risk_level=state.severity_output.risk_level.value,
        )
        state.audit_trail.append(entry)
        self._why(state, "Human review flagged — ASHA worker or PHC clinician must review this assessment")

    def _why(self, state: OrchestrationState, reason: str) -> None:
        state.why_chain.append(reason)
        logger.debug("orchestrator.why", session=state.session_id, reason=reason[:120])

    # ── Result builder ─────────────────────────────────────────────────────────

    def _build_result(
        self, state: OrchestrationState, elapsed_ms: int
    ) -> OrchestrationResult:
        sev = state.severity_output
        triage = state.triage_output
        locale = state.locale

        # Fallback values if a phase failed
        risk_level = sev.risk_level if sev else RiskLevel.YELLOW
        routing = state.routing_decision or RoutingDecision.CONSULT

        return OrchestrationResult(
            session_id=state.session_id,
            routing_decision=routing,
            risk_level=risk_level,

            # Core triage
            symptoms=triage.symptoms if triage else [],
            duration=triage.duration if triage else None,
            warning_signs=sev.warning_signs if sev else [],
            recommended_action=sev.recommended_action if sev else "Consult a healthcare professional.",
            recommendations=sev.recommendations if sev else [],
            reasoning=sev.reasoning if sev else [],
            requires_human_review=sev.requires_human_review if sev else True,
            escalation_required=sev.escalation_required if sev else False,
            disclaimer=sev.disclaimer if sev else get_disclaimer(locale),

            # Downstream outputs
            teleconsult=state.teleconsult_output,
            stock=state.stock_output,
            followup=state.followup_output,
            emergency=state.emergency_output,

            # Explainability
            why_chain=state.why_chain,
            audit_trail=state.audit_trail,
            agent_steps=state.agent_steps,

            confidence=sev.confidence if sev else 0.0,
            ai_provider=self.provider.provider_name if self.provider else "rule_based",
            elapsed_ms=elapsed_ms,
        )
