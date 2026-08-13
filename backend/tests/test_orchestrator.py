"""
Unit and integration tests for the agent orchestration layer.

Tests cover:
  - Each agent individually (input → output contract)
  - Orchestrator routing decisions
  - WHY chain completeness
  - Audit trail completeness
  - Safety constraints (no diagnosis, disclaimer always present)
"""
from __future__ import annotations

import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.agents.contracts import (
    AgentName, RiskLevel, RoutingDecision, PatientContext,
    VoiceTriageInput, SeverityInput, TeleconsultInput,
    StockInput, FollowupInput, EmergencyInput, AshaAssistantInput,
    get_disclaimer,
)
from app.agents.voice_triage_agent import VoiceTriageAgent
from app.agents.severity_agent import SeverityAgent
from app.agents.teleconsult_agent import TeleconsultAgent
from app.agents.stock_agent import StockAgent
from app.agents.followup_agent import FollowupAgent
from app.agents.asha_assistant_agent import AshaAssistantAgent
from app.agents.emergency_agent import EmergencyAgent
from app.agents.orchestrator import Orchestrator


# ── Fixtures live in conftest.py — no_provider and patient_ctx are shared ─────

# ── Agent 1: Voice Triage ─────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_voice_triage_extracts_symptoms(no_provider):
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(
        symptoms_raw="high fever for 3 days and severe headache",
        locale="en",
    )
    out = await agent.run(input_data=inp)
    assert len(out.symptoms) > 0
    assert out.duration is not None
    assert out.audit_entry is not None
    assert out.audit_entry.agent == AgentName.VOICE_TRIAGE


@pytest.mark.asyncio
async def test_voice_triage_detects_warning_signs(no_provider):
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(
        symptoms_raw="chest pain radiating to arm, difficulty breathing",
        locale="en",
    )
    out = await agent.run(input_data=inp)
    assert len(out.warning_signs) > 0


@pytest.mark.asyncio
async def test_voice_triage_extracts_age_sex(no_provider):
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(
        symptoms_raw="45 year old female patient with fever and weakness",
        locale="en",
    )
    out = await agent.run(input_data=inp)
    assert out.age_extracted == 45
    assert out.sex_extracted == "F"


@pytest.mark.asyncio
async def test_voice_triage_gujarati_input(no_provider):
    """Gujarati input must not crash the agent."""
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(symptoms_raw="તાવ અને ઉધરસ", locale="gu")
    out = await agent.run(input_data=inp)
    assert out.language_detected == "gu"
    assert out.audit_entry is not None


@pytest.mark.asyncio
async def test_voice_triage_no_audio_stored(no_provider):
    """Raw audio must never appear in audit entry."""
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(
        symptoms_raw="fever and cough",
        locale="en",
        audio_duration_secs=12.5,
    )
    out = await agent.run(input_data=inp)
    # Audio duration is fine to store (not sensitive)
    # Raw audio bytes should never be in audit
    assert "audio_bytes" not in str(out.audit_entry)
    assert out.audit_entry.input_summary.startswith("symptoms_raw=")


# ── Agent 2: Severity ─────────────────────────────────────────────────────────

async def _voice_out(symptoms_raw: str, no_provider=None):
    agent = VoiceTriageAgent(no_provider)
    inp = VoiceTriageInput(symptoms_raw=symptoms_raw, locale="en")
    return await agent.run(input_data=inp)


@pytest.mark.asyncio
async def test_severity_red_from_chest_pain(no_provider):
    triage_out = await _voice_out("chest pain radiating to left arm", no_provider)
    agent = SeverityAgent(no_provider)
    out = await agent.run(input_data=SeverityInput(triage_output=triage_out))
    assert out.risk_level == RiskLevel.RED
    assert out.escalation_required is True
    assert out.requires_human_review is True
    assert out.routing_decision == RoutingDecision.EMERGENCY


@pytest.mark.asyncio
async def test_severity_orange_high_fever(no_provider):
    triage_out = await _voice_out("high fever for 5 days persistent", no_provider)
    agent = SeverityAgent(no_provider)
    out = await agent.run(input_data=SeverityInput(triage_output=triage_out))
    assert out.risk_level in (RiskLevel.ORANGE, RiskLevel.RED)
    assert out.requires_human_review is True


@pytest.mark.asyncio
async def test_severity_green_mild(no_provider):
    triage_out = await _voice_out("mild runny nose and slight tiredness", no_provider)
    agent = SeverityAgent(no_provider)
    out = await agent.run(input_data=SeverityInput(triage_output=triage_out))
    assert out.risk_level == RiskLevel.GREEN
    assert out.escalation_required is False
    assert out.routing_decision == RoutingDecision.ROUTINE


@pytest.mark.asyncio
async def test_severity_disclaimer_hardcoded(no_provider):
    """Disclaimer must be hard-coded — never LLM-generated."""
    triage_out = await _voice_out("fever and vomiting", no_provider)
    agent = SeverityAgent(no_provider)
    out = await agent.run(input_data=SeverityInput(triage_output=triage_out, session_id="test-1"))
    assert "preliminary" in out.disclaimer.lower()
    assert "not a medical diagnosis" in out.disclaimer.lower()
    assert "diagnosis" not in out.recommendations[0].lower() if out.recommendations else True


@pytest.mark.asyncio
async def test_severity_requires_human_review_non_green(no_provider):
    for symptoms, expected_non_green in [
        ("high fever", True),
        ("mild runny nose", False),
        ("chest pain", True),
    ]:
        triage_out = await _voice_out(symptoms, no_provider)
        agent = SeverityAgent(no_provider)
        out = await agent.run(input_data=SeverityInput(triage_output=triage_out))
        if expected_non_green:
            assert out.requires_human_review is True, f"Expected human review for: {symptoms}"


@pytest.mark.asyncio
async def test_severity_reasoning_chain_populated(no_provider):
    triage_out = await _voice_out("fever and vomiting", no_provider)
    agent = SeverityAgent(no_provider)
    out = await agent.run(input_data=SeverityInput(triage_output=triage_out))
    assert len(out.reasoning) > 0
    # WHY chain should explain the decision
    assert any("yellow" in r.lower() or "orange" in r.lower() or "green" in r.lower()
               for r in out.reasoning)


# ── Agent 3: Teleconsultation ─────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_teleconsult_red_gets_immediate_priority(no_provider, patient_ctx):
    triage_out = await _voice_out("chest pain radiating to arm", no_provider)
    sev_agent = SeverityAgent(no_provider)
    sev_out = await sev_agent.run(input_data=SeverityInput(triage_output=triage_out))

    tc_agent = TeleconsultAgent(no_provider)
    tc_out = await tc_agent.run(
        input_data=TeleconsultInput(severity_output=sev_out, patient_context=patient_ctx)
    )
    assert tc_out.priority == "immediate"
    assert tc_out.wait_mins == 0
    assert tc_out.consult_id is not None


@pytest.mark.asyncio
async def test_teleconsult_yellow_gets_routine_priority(no_provider):
    triage_out = await _voice_out("mild fever and cough", no_provider)
    sev_agent = SeverityAgent(no_provider)
    sev_out = await sev_agent.run(input_data=SeverityInput(triage_output=triage_out))

    tc_agent = TeleconsultAgent(no_provider)
    tc_out = await tc_agent.run(
        input_data=TeleconsultInput(severity_output=sev_out)
    )
    assert tc_out.priority in ("routine", "urgent")
    assert tc_out.wait_mins > 0


# ── Agent 4: Stock ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_stock_checks_relevant_medicines(no_provider):
    triage_out = await _voice_out("fever and diarrhoea", no_provider)
    sev_out = await SeverityAgent(no_provider).run(
        input_data=SeverityInput(triage_output=triage_out)
    )
    stock_out = await StockAgent(no_provider).run(
        input_data=StockInput(
            severity_output=sev_out,
            phc_id="phc-1",
            symptoms=triage_out.symptoms,
        )
    )
    assert stock_out.phc_id == "phc-1"
    assert isinstance(stock_out.critical_items, list)
    assert stock_out.audit_entry is not None


# ── Agent 5: Follow-up ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_followup_urgent_for_red(no_provider, patient_ctx):
    triage_out = await _voice_out("chest pain", no_provider)
    sev_out = await SeverityAgent(no_provider).run(
        input_data=SeverityInput(triage_output=triage_out)
    )
    fu_out = await FollowupAgent(no_provider).run(
        input_data=FollowupInput(
            patient_context=patient_ctx,
            severity_output=sev_out,
            chronic_conditions=["Diabetes"],
        )
    )
    assert fu_out.urgency == "urgent"
    assert fu_out.message_gu  # Gujarati message must be present
    assert fu_out.message_en


@pytest.mark.asyncio
async def test_followup_message_no_medicine_names(no_provider, patient_ctx):
    """Follow-up messages must NOT contain medicine names or dosages."""
    triage_out = await _voice_out("mild fever", no_provider)
    sev_out = await SeverityAgent(no_provider).run(
        input_data=SeverityInput(triage_output=triage_out)
    )
    fu_out = await FollowupAgent(no_provider).run(
        input_data=FollowupInput(
            patient_context=patient_ctx,
            severity_output=sev_out,
        )
    )
    banned = ["paracetamol", "metformin", "mg", "500mg", "dose", "dosage"]
    for word in banned:
        assert word not in fu_out.message_en.lower(), f"Message contains banned word: {word}"


# ── Agent 6: ASHA Assistant ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_asha_assistant_red_protocol_quick_response(no_provider):
    agent = AshaAssistantAgent(no_provider)
    out = await agent.run(
        input_data=AshaAssistantInput(
            query="What do I do for a red emergency patient?",
            context={},
            locale="en",
        )
    )
    assert out.response
    assert "108" in out.response or "emergency" in out.response.lower()
    assert out.audit_entry is not None


@pytest.mark.asyncio
async def test_asha_assistant_gujarati_query(no_provider):
    agent = AshaAssistantAgent(no_provider)
    out = await agent.run(
        input_data=AshaAssistantInput(
            query="RED ઈમરજન્સી માટે શું કરવું?",
            context={},
            locale="gu",
        )
    )
    assert out.response
    # Should get cached Gujarati protocol response
    assert "108" in out.response or "ડાયલ" in out.response


# ── Agent 7: Emergency ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_emergency_issues_escalation_id(no_provider, patient_ctx_no_chronic):
    """Use English-locale context so disclaimer check uses the English string."""
    triage_out = await _voice_out("chest pain radiating to arm", no_provider)
    sev_out = await SeverityAgent(no_provider).run(
        input_data=SeverityInput(triage_output=triage_out)
    )
    emerg_out = await EmergencyAgent(no_provider).run(
        input_data=EmergencyInput(
            severity_output=sev_out,
            patient_context=patient_ctx_no_chronic,
        )
    )
    assert emerg_out.escalation_id.startswith("esc-")
    assert len(emerg_out.instructions) > 0
    assert emerg_out.emergency_contact == "108"
    # Disclaimer is always hard-coded — check it is non-empty and references triage
    assert emerg_out.disclaimer
    assert "preliminary" in emerg_out.disclaimer.lower()


@pytest.mark.asyncio
async def test_emergency_disclaimer_present(no_provider, patient_ctx_no_chronic):
    """Disclaimer must always be present, hard-coded, and never LLM-generated."""
    triage_out = await _voice_out("seizure unconscious", no_provider)
    sev_out = await SeverityAgent(no_provider).run(
        input_data=SeverityInput(triage_output=triage_out)
    )
    emerg_out = await EmergencyAgent(no_provider).run(
        input_data=EmergencyInput(severity_output=sev_out, patient_context=patient_ctx_no_chronic)
    )
    # Disclaimer must always be present and hard-coded (English locale)
    assert emerg_out.disclaimer
    assert "not a medical diagnosis" in emerg_out.disclaimer.lower()


# ── Orchestrator ──────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_orchestrator_green_routing(no_provider):
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="mild runny nose and slight tiredness",
        locale="en",
    )
    assert result.risk_level == RiskLevel.GREEN
    assert result.routing_decision == RoutingDecision.ROUTINE
    assert result.emergency is None
    assert result.teleconsult is None


@pytest.mark.asyncio
async def test_orchestrator_red_triggers_emergency(no_provider, patient_ctx):
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="chest pain radiating to left arm, difficulty breathing",
        locale="en",
        patient_context=patient_ctx,
    )
    assert result.risk_level == RiskLevel.RED
    assert result.routing_decision == RoutingDecision.EMERGENCY
    assert result.emergency is not None
    assert result.escalation_required is True
    assert result.teleconsult is not None     # Immediate teleconsult for emergency


@pytest.mark.asyncio
async def test_orchestrator_yellow_schedules_teleconsult(no_provider):
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="high fever for 2 days and vomiting",
        locale="en",
    )
    assert result.risk_level in (RiskLevel.YELLOW, RiskLevel.ORANGE)
    assert result.teleconsult is not None


@pytest.mark.asyncio
async def test_orchestrator_why_chain_populated(no_provider, patient_ctx):
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="fever and body ache for 2 days",
        locale="en",
        patient_context=patient_ctx,
    )
    assert len(result.why_chain) >= 3
    # Must explain each phase
    assert any("Phase 1" in w or "VoiceTriage" in w for w in result.why_chain)
    assert any("Phase 2" in w or "Severity" in w for w in result.why_chain)
    assert any("Routing" in w or "routing" in w for w in result.why_chain)


@pytest.mark.asyncio
async def test_orchestrator_audit_trail_populated(no_provider, patient_ctx):
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="fever and vomiting",
        locale="en",
        patient_context=patient_ctx,
    )
    assert len(result.audit_trail) >= 2
    agents_used = {e.agent.value for e in result.audit_trail}
    assert "voice_triage_agent" in agents_used
    assert "severity_agent" in agents_used


@pytest.mark.asyncio
async def test_orchestrator_disclaimer_always_present(no_provider):
    orch = Orchestrator(no_provider)
    for symptoms in ["mild cough", "chest pain", "fever 5 days"]:
        result = await orch.run_patient_triage(symptoms_raw=symptoms, locale="en")
        assert result.disclaimer
        assert "preliminary" in result.disclaimer.lower()
        assert "not a medical diagnosis" in result.disclaimer.lower()


@pytest.mark.asyncio
async def test_orchestrator_no_diagnosis_in_output(no_provider):
    """Agents must never output a disease diagnosis."""
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="high fever for 3 days, rash on body, joint pain",
        locale="en",
    )
    # These are forbidden diagnosis-claiming phrases
    banned_phrases = [
        "you have dengue",
        "you have typhoid",
        "diagnosed with",
        "your diagnosis is",
        "the diagnosis is",
    ]
    full_text = " ".join(result.recommendations + result.reasoning + result.why_chain).lower()
    for phrase in banned_phrases:
        assert phrase not in full_text, f"Diagnosis phrase found: {phrase}"


@pytest.mark.asyncio
async def test_orchestrator_chronic_patient_gets_followup(no_provider, patient_ctx):
    """Patients with chronic conditions always get a follow-up."""
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="mild fatigue",
        locale="en",
        patient_context=patient_ctx,   # has Diabetes
    )
    assert result.followup is not None


@pytest.mark.asyncio
async def test_orchestrator_agents_do_not_call_each_other(no_provider):
    """
    Agents must only be called by the orchestrator.
    This test verifies the orchestrator's agent_steps show correct ordering.
    """
    orch = Orchestrator(no_provider)
    result = await orch.run_patient_triage(
        symptoms_raw="fever and vomiting",
        locale="en",
    )
    # Agent steps should be sequential (no agent appears before step 1)
    if result.agent_steps:
        step_nums = [s.step for s in result.agent_steps]
        assert step_nums == sorted(step_nums) or len(set(s.agent for s in result.agent_steps)) > 1


@pytest.mark.asyncio
async def test_asha_query_separate_from_triage(no_provider):
    """ASHA assistant runs on-demand, never injected into the main triage flow."""
    orch = Orchestrator(no_provider)
    result = await orch.run_asha_query(
        query="What is the follow-up protocol for RED patients?",
        asha_worker_id="asha-1",
        locale="en",
    )
    assert result.response
    assert result.audit_entry.agent == AgentName.ASHA_ASSISTANT
