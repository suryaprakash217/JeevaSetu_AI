"""
Tests for the new triage workflow endpoints and typed schemas.

Tests cover:
  - Pydantic schema validation (WarningSign, RecommendedAction, PatientSymptoms,
    RiskAssessment, TriageSessionCreate, TriageAnalyzeRequest, TeleconsultationRequest,
    FollowUpTask, TriageResult)
  - Safety validator (_validate_triage_output)
  - Orchestrator integration via the new workflow path
  - TeleconsultationRequest typed schema
  - FollowUpTask typed schema with safety constraint
"""
from __future__ import annotations

import pytest
from datetime import datetime, timezone, timedelta
from pydantic import ValidationError

from app.schemas import (
    WarningSign, RecommendedAction, PatientSymptoms, RiskAssessment,
    TriageSessionCreate, TriageSessionOut, TriageAnalyzeRequest,
    TeleconsultationRequest, FollowUpTask, FollowUpTaskOut,
    TeleconsultResult, FollowUpResult, EmergencyResult, TriageResult,
)
from app.api.v1.triage_workflow import _validate_triage_output


# ── Schema validation ──────────────────────────────────────────────────────────

class TestWarningSign:
    def test_valid(self):
        ws = WarningSign(label="Chest pain", severity="critical", action_required="Call 108")
        assert ws.label == "Chest pain"
        assert ws.severity == "critical"

    def test_defaults(self):
        ws = WarningSign(label="Fever")
        assert ws.severity == "moderate"
        assert ws.action_required == ""


class TestRecommendedAction:
    def test_valid(self):
        ra = RecommendedAction(priority=1, action="Call 108", urgency="immediate", category="emergency")
        assert ra.priority == 1
        assert ra.urgency == "immediate"

    def test_defaults(self):
        ra = RecommendedAction(priority=2, action="Rest and hydrate")
        assert ra.urgency == "routine"
        assert ra.category == "general"


class TestPatientSymptoms:
    def test_valid_full(self):
        ps = PatientSymptoms(
            raw_input="high fever and cough for 3 days",
            primary=["fever", "cough"],
            duration="3 days",
            severity_reported="moderate",
            age=35,
            sex="F",
            language_detected="gu",
        )
        assert ps.primary == ["fever", "cough"]
        assert ps.duration == "3 days"
        assert ps.age == 35

    def test_raw_input_required(self):
        with pytest.raises(ValidationError):
            PatientSymptoms(raw_input="")     # min_length=1

    def test_raw_input_max_length(self):
        with pytest.raises(ValidationError):
            PatientSymptoms(raw_input="x" * 3001)   # max_length=3000


class TestRiskAssessment:
    def test_valid(self):
        ra = RiskAssessment(
            risk_level="yellow",
            routing_decision="consult",
            confidence=0.80,
            source="rule_based",
            reasoning=["Fever for 2 days", "No warning signs"],
            warning_signs=[WarningSign(label="High fever")],
            recommended_actions=[RecommendedAction(priority=1, action="See PHC within 24h")],
            requires_human_review=True,
            escalation_required=False,
            disclaimer="⚠️ Preliminary triage only — not a medical diagnosis.",
        )
        assert ra.risk_level == "yellow"
        assert ra.requires_human_review is True

    def test_no_diagnosis_field(self):
        """RiskAssessment must never have a diagnosis field."""
        ra = RiskAssessment(
            risk_level="green",
            routing_decision="routine",
            confidence=0.70,
            source="rule_based",
            reasoning=[],
            warning_signs=[],
            recommended_actions=[],
            requires_human_review=False,
            escalation_required=False,
            disclaimer="disclaimer",
        )
        assert not hasattr(ra, "diagnosis"), "diagnosis field must never appear"


class TestTriageSessionCreate:
    def test_valid(self):
        sc = TriageSessionCreate(locale="gu", phc_id="phc-1")
        assert sc.locale == "gu"
        assert sc.phc_id == "phc-1"
        assert sc.chronic_conditions == []

    def test_invalid_locale_normalised_to_gu(self):
        sc = TriageSessionCreate(locale="xx")
        assert sc.locale == "gu"

    def test_locale_hi(self):
        sc = TriageSessionCreate(locale="hi")
        assert sc.locale == "hi"


class TestTriageAnalyzeRequest:
    def test_valid_minimal(self):
        req = TriageAnalyzeRequest(
            session_id="ts-abc123",
            symptoms_raw="fever and cough",
        )
        assert req.session_id == "ts-abc123"
        assert req.locale == "gu"
        assert req.include_stock_check is True

    def test_symptoms_too_short(self):
        with pytest.raises(ValidationError):
            TriageAnalyzeRequest(session_id="ts-1", symptoms_raw="ab")   # min_length=3

    def test_symptoms_too_long(self):
        with pytest.raises(ValidationError):
            TriageAnalyzeRequest(session_id="ts-1", symptoms_raw="x" * 3001)


class TestTeleconsultationRequest:
    def test_valid(self):
        req = TeleconsultationRequest(patient_id="pt-1")
        assert req.preferred_mode == "video"
        assert req.priority == "routine"

    def test_invalid_mode_normalised(self):
        req = TeleconsultationRequest(patient_id="pt-1", preferred_mode="unknown")
        assert req.preferred_mode == "video"

    def test_invalid_priority_normalised(self):
        req = TeleconsultationRequest(patient_id="pt-1", priority="critical")
        assert req.priority == "routine"

    def test_immediate_priority(self):
        req = TeleconsultationRequest(patient_id="pt-1", priority="immediate")
        assert req.priority == "immediate"


class TestFollowUpTask:
    def test_valid(self):
        fut = FollowUpTask(
            patient_id="pt-1",
            due_date=datetime.now(timezone.utc) + timedelta(days=3),
            channel="whatsapp",
            urgency="routine",
            message_en="Please visit PHC this week for a check-up.",
            message_gu="કૃપા કરીને આ અઠવાડિયે PHC ની મુલાકાત લો.",
        )
        assert fut.channel == "whatsapp"
        assert fut.urgency == "routine"

    def test_invalid_channel_normalised(self):
        fut = FollowUpTask(
            patient_id="pt-1",
            due_date=datetime.now(timezone.utc),
            message_en="Check-up reminder",
            message_gu="ચેક-અપ રીમાઇન્ડર",
            channel="telegram",    # not allowed
        )
        assert fut.channel == "whatsapp"

    def test_message_en_required(self):
        with pytest.raises(ValidationError):
            FollowUpTask(
                patient_id="pt-1",
                due_date=datetime.now(timezone.utc),
                message_en="",      # min_length=1
                message_gu="valid",
            )


# ── Safety validator ──────────────────────────────────────────────────────────

class TestSafetyValidator:
    def test_valid_passes(self):
        _validate_triage_output({
            "risk_level": "yellow",
            "requires_human_review": True,
            "disclaimer": "Preliminary triage only",
        })

    def test_diagnosis_field_rejected(self):
        with pytest.raises(ValueError, match="diagnosis"):
            _validate_triage_output({
                "risk_level": "yellow",
                "diagnosis": "Dengue fever",   # FORBIDDEN
                "requires_human_review": True,
                "disclaimer": "Preliminary triage only",
            })

    def test_missing_disclaimer_rejected(self):
        with pytest.raises(ValueError, match="disclaimer"):
            _validate_triage_output({
                "risk_level": "green",
                "requires_human_review": False,
                "disclaimer": "",              # FORBIDDEN
            })

    def test_invalid_risk_level_rejected(self):
        with pytest.raises(ValueError, match="invalid risk_level"):
            _validate_triage_output({
                "risk_level": "extreme",       # FORBIDDEN
                "requires_human_review": True,
                "disclaimer": "Preliminary triage only",
            })

    def test_non_green_without_human_review_rejected(self):
        with pytest.raises(ValueError, match="requires_human_review"):
            _validate_triage_output({
                "risk_level": "red",
                "requires_human_review": False,   # FORBIDDEN for non-green
                "disclaimer": "Preliminary triage only",
            })

    def test_green_without_human_review_ok(self):
        # GREEN does not require human review
        _validate_triage_output({
            "risk_level": "green",
            "requires_human_review": False,
            "disclaimer": "Preliminary triage only",
        })


# ── Orchestrator integration (no DB, no AI provider) ─────────────────────────

@pytest.mark.asyncio
async def test_workflow_green_path_via_orchestrator(no_provider):
    """The workflow produces a valid TriageResult for mild symptoms."""
    from app.agents.orchestrator import Orchestrator
    from app.agents.contracts import RiskLevel

    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="mild runny nose",
        locale="en",
    )

    # Build the dict the way the endpoint does
    result_dict = {
        "session_id": result.session_id,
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
        "teleconsult": None,
        "followup": None,
        "emergency": None,
        "confidence": result.confidence,
        "source": "rule_based",
        "ai_provider": result.ai_provider,
        "why_chain": result.why_chain,
        "symptoms_structured": None,
        "agent_trace": [],
        "elapsed_ms": result.elapsed_ms,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    # Safety gate must pass
    _validate_triage_output(result_dict)

    # Pydantic validation must pass
    triage_result = TriageResult(**result_dict)
    assert triage_result.risk_level == "green"
    assert triage_result.status == "complete"
    assert "preliminary" in triage_result.disclaimer.lower()
    assert "diagnosis" not in triage_result.model_fields


@pytest.mark.asyncio
async def test_workflow_red_path_safety(no_provider, patient_ctx):
    """RED path: emergency present, requires_human_review=True, disclaimer present."""
    from app.agents.orchestrator import Orchestrator

    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="chest pain radiating to left arm difficulty breathing",
        locale="en",
        patient_context=patient_ctx,
    )

    assert result.risk_level.value == "red"
    assert result.requires_human_review is True
    assert result.escalation_required is True
    assert result.disclaimer
    assert "preliminary" in result.disclaimer.lower()
    assert result.emergency is not None
    assert result.teleconsult is not None   # Immediate consult for RED

    # Full safety check
    result_dict = {
        "risk_level": result.risk_level.value,
        "requires_human_review": result.requires_human_review,
        "disclaimer": result.disclaimer,
    }
    _validate_triage_output(result_dict)   # must not raise


@pytest.mark.asyncio
async def test_workflow_disclaimer_all_risk_levels(no_provider):
    """Disclaimer is always present — hard-coded, never empty."""
    from app.agents.orchestrator import Orchestrator

    orch = Orchestrator(no_provider)
    for symptoms in [
        "mild headache",
        "high fever for 3 days",
        "chest pain radiating to arm",
    ]:
        result = await orch.run_patient_triage(symptoms_raw=symptoms, locale="en")
        assert result.disclaimer, f"disclaimer empty for: {symptoms}"
        assert "preliminary" in result.disclaimer.lower()
        assert "diagnosis" not in result.disclaimer.lower().replace("not a medical diagnosis", "")


@pytest.mark.asyncio
async def test_workflow_no_diagnosis_in_any_field(no_provider):
    """No output field may contain a disease diagnosis claim."""
    from app.agents.orchestrator import Orchestrator

    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="high fever rash joint pain",
        locale="en",
    )

    banned = [
        "you have dengue", "you have malaria", "diagnosed with",
        "your diagnosis is", "the diagnosis is",
    ]
    full_text = " ".join(
        result.recommendations + result.reasoning + result.why_chain
    ).lower()

    for phrase in banned:
        assert phrase not in full_text, f"Banned phrase found: {phrase!r}"
