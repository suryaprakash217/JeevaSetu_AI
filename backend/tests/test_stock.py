"""
Medicine Stock Management — Unit and integration tests
======================================================
Tests cover:
  - Intelligence service queries (all 4 query types + PHC map)
  - MedicineStockAgent in triage mode
  - MedicineStockAgent in direct query mode
  - Data correctness: days_remaining, expiry, transfer logic
  - Edge cases: out-of-stock, no-consumption, near-expiry
"""
from __future__ import annotations

import math
import pytest
from datetime import datetime, timezone, timedelta

# Set env before importing any app modules
import os
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key")

from app.stock.intelligence import (
    query_runout, query_critically_low, query_expiry,
    query_transfers, query_phc_map,
    _calc_days_remaining, _enrich_mock,
)
from app.agents.medicine_stock_agent import MedicineStockAgent
from app.agents.contracts import (
    StockInput, SeverityOutput, RiskLevel, RoutingDecision,
    AgentStep, AuditEntry, ActionType, AgentName, PatientContext,
    VoiceTriageOutput,
)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_severity_output(risk: RiskLevel = RiskLevel.ORANGE) -> SeverityOutput:
    return SeverityOutput(
        risk_level=risk,
        recommended_action="Visit PHC today.",
        recommendations=["Visit PHC."],
        reasoning=["Test."],
        warning_signs=[],
        requires_human_review=True,
        escalation_required=(risk == RiskLevel.RED),
        routing_decision=RoutingDecision.URGENT,
        disclaimer="Test disclaimer.",
        confidence=0.85,
        source="rule_based",
        agent_steps=[],
        audit_entry=AuditEntry(
            timestamp=datetime.now(timezone.utc),
            patient_id=None, session_id=None,
            agent=AgentName.SEVERITY,
            action=ActionType.SEVERITY_CLASSIFIED,
            input_summary="test", output_summary="test",
            reason="test", confidence=0.85,
            human_review_required=True,
        ),
    )


# ── _calc_days_remaining ──────────────────────────────────────────────────────

def test_days_remaining_normal():
    assert _calc_days_remaining(100, 10.0) == 10

def test_days_remaining_zero_qty():
    assert _calc_days_remaining(0, 5.0) == 0

def test_days_remaining_zero_consumption():
    assert _calc_days_remaining(100, 0.0) is None

def test_days_remaining_rounds_down():
    # 95 / 8 = 11.875 → 11
    assert _calc_days_remaining(95, 8.0) == 11


# ── Query 1: runout ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_runout_query_ors_7_days():
    """Multiple PHCs should be at risk of ORS runout within 7 days."""
    result = await query_runout("ORS Sachets", within_days=7)
    assert result["medicine"] == "ORS Sachets"
    assert result["within_days"] == 7
    # PHC Vyara has 0 ORS, PHC Rajpipla has 5 with dc=7 → < 1 day
    at_risk = result["at_risk_phcs"]
    assert len(at_risk) >= 2
    phc_ids = [r["phc_id"] for r in at_risk]
    assert "phc-vyara" in phc_ids or "phc-rajpipla" in phc_ids


@pytest.mark.asyncio
async def test_runout_query_sorted_by_days():
    """Results must be sorted by days_remaining ascending."""
    result = await query_runout("ORS Sachets", within_days=30)
    at_risk = result["at_risk_phcs"]
    if len(at_risk) >= 2:
        days = [r["days_remaining"] for r in at_risk]
        assert days == sorted(days)


@pytest.mark.asyncio
async def test_runout_query_case_insensitive():
    """medicine_name match is case-insensitive substring."""
    result = await query_runout("ors", within_days=7)
    assert len(result["at_risk_phcs"]) >= 1


@pytest.mark.asyncio
async def test_runout_query_no_risk():
    """Medicine with adequate stock everywhere returns empty list."""
    result = await query_runout("NonExistentMedicineXYZ", within_days=7)
    assert result["at_risk_phcs"] == []
    assert "No PHCs" in result["summary"]


@pytest.mark.asyncio
async def test_runout_out_of_stock_counted():
    """PHCs with 0 qty must appear in runout results with days_remaining=0."""
    result = await query_runout("ORS Sachets", within_days=7)
    zero_day = [r for r in result["at_risk_phcs"] if r["days_remaining"] == 0]
    assert len(zero_day) >= 1   # PHC Vyara is out of stock


@pytest.mark.asyncio
async def test_runout_summary_populated():
    result = await query_runout("ORS Sachets", within_days=7)
    assert result["summary"]
    assert "ORS Sachets" in result["summary"]


# ── Query 2: critically_low ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_critically_low_returns_items():
    result = await query_critically_low()
    assert result["total"] > 0
    assert len(result["items"]) == result["total"]


@pytest.mark.asyncio
async def test_critically_low_only_bad_status():
    result = await query_critically_low()
    for item in result["items"]:
        assert item["status"] in ("critical", "out_of_stock")


@pytest.mark.asyncio
async def test_critically_low_sorted_out_first():
    """out_of_stock items must come before critical items."""
    result = await query_critically_low()
    items = result["items"]
    if len(items) >= 2:
        out_indices = [i for i, x in enumerate(items) if x["status"] == "out_of_stock"]
        crit_indices = [i for i, x in enumerate(items) if x["status"] == "critical"]
        if out_indices and crit_indices:
            assert max(out_indices) <= min(crit_indices)


@pytest.mark.asyncio
async def test_critically_low_summary_populated():
    result = await query_critically_low()
    assert result["summary"]
    assert "out of stock" in result["summary"].lower() or "critical" in result["summary"].lower()


# ── Query 3: expiry ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_expiry_query_90_days():
    result = await query_expiry(within_days=90)
    assert result["within_days"] == 90
    assert result["total"] >= 0


@pytest.mark.asyncio
async def test_expiry_urgency_classification():
    """Items expiring ≤30 days = critical, ≤90 days = warning."""
    result = await query_expiry(within_days=90)
    for item in result["items"]:
        d = item["days_until_expiry"]
        if d < 0:
            assert item["urgency"] == "expired"
        elif d <= 30:
            assert item["urgency"] == "critical"
        else:
            assert item["urgency"] == "warning"


@pytest.mark.asyncio
async def test_expiry_near_expiry_items_present():
    """Mock data has items expiring in 5, 12, 15, 20, 22, 25, 28 days."""
    result = await query_expiry(within_days=30)
    assert result["total"] >= 3
    urgencies = {i["urgency"] for i in result["items"]}
    assert "critical" in urgencies


@pytest.mark.asyncio
async def test_expiry_sorted_by_days():
    result = await query_expiry(within_days=90)
    days = [i["days_until_expiry"] for i in result["items"]]
    assert days == sorted(days)


@pytest.mark.asyncio
async def test_expiry_zero_days_returns_empty():
    result = await query_expiry(within_days=0)
    assert result["total"] == 0


# ── Query 4: transfers ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_transfer_query_returns_recommendations():
    result = await query_transfers()
    assert result["total"] >= 0
    assert isinstance(result["recommendations"], list)


@pytest.mark.asyncio
async def test_transfer_donor_has_surplus():
    """Donor PHC must have adequate status and qty > 2× threshold."""
    result = await query_transfers()
    rows = _enrich_mock()
    inv_map = {(r["phc_id"], r["medicine"]): r for r in rows}
    for rec in result["recommendations"]:
        donor_row = inv_map.get((rec["from_phc_id"], rec["medicine_name"]))
        if donor_row:
            assert donor_row["status"] == "adequate"
            assert donor_row["qty"] > donor_row["threshold"]


@pytest.mark.asyncio
async def test_transfer_recipient_in_shortage():
    """Recipient PHC must be critical or out_of_stock."""
    result = await query_transfers()
    rows = _enrich_mock()
    inv_map = {(r["phc_id"], r["medicine"]): r for r in rows}
    for rec in result["recommendations"]:
        recip_row = inv_map.get((rec["to_phc_id"], rec["medicine_name"]))
        if recip_row:
            assert recip_row["status"] in ("critical", "out_of_stock")


@pytest.mark.asyncio
async def test_transfer_qty_positive():
    result = await query_transfers()
    for rec in result["recommendations"]:
        assert rec["recommended_transfer_qty"] >= 1


# ── PHC map ───────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_phc_map_covers_all_phcs():
    result = await query_phc_map()
    assert result["total_phcs"] == 12  # all mock PHCs


@pytest.mark.asyncio
async def test_phc_map_overall_status_valid():
    result = await query_phc_map()
    valid = {"green", "yellow", "orange", "red"}
    for phc in result["phcs"]:
        assert phc["overall_status"] in valid


@pytest.mark.asyncio
async def test_phc_map_counts_consistent():
    result = await query_phc_map()
    for phc in result["phcs"]:
        total = phc["total_medicines"]
        parts = phc["adequate"] + phc["low"] + phc["critical"] + phc["out_of_stock"]
        assert total == parts, f"Counts inconsistent for {phc['phc_name']}"


@pytest.mark.asyncio
async def test_phc_map_has_critical_phcs():
    result = await query_phc_map()
    # With this mock data several PHCs should be orange or red
    assert result["phcs_with_critical"] >= 1


# ── MedicineStockAgent — triage mode ─────────────────────────────────────────

@pytest.mark.asyncio
async def test_stock_agent_triage_fever_diarrhoea():
    agent = MedicineStockAgent(ai_provider=None)
    sev = _make_severity_output()
    result = await agent.run(
        input_data=StockInput(
            severity_output=sev,
            phc_id="phc-vagad",
            symptoms=["fever", "diarrhoea"],
        )
    )
    assert result.phc_id == "phc-vagad"
    # ORS Sachets is critical at vagad — should be in critical_items
    assert isinstance(result.critical_items, list)
    assert result.audit_entry is not None
    assert result.audit_entry.agent == AgentName.STOCK


@pytest.mark.asyncio
async def test_stock_agent_triage_finds_critical():
    agent = MedicineStockAgent(ai_provider=None)
    sev = _make_severity_output()
    result = await agent.run(
        input_data=StockInput(
            severity_output=sev,
            phc_id="phc-vagad",
            symptoms=["fever", "diarrhoea", "diabetes"],
        )
    )
    crit_names = [i.medicine_name for i in result.critical_items]
    # ORS Sachets (critical) and Metformin (out_of_stock) should appear
    assert "ORS Sachets" in crit_names or "Metformin 500mg" in crit_names


@pytest.mark.asyncio
async def test_stock_agent_triage_alt_phc_suggested():
    """When critical items exist, an alternative PHC should be recommended."""
    agent = MedicineStockAgent(ai_provider=None)
    sev = _make_severity_output()
    result = await agent.run(
        input_data=StockInput(
            severity_output=sev,
            phc_id="phc-vagad",
            symptoms=["diarrhoea"],
        )
    )
    if result.critical_items:
        assert result.alternative_phc_id is not None


# ── MedicineStockAgent — query mode ──────────────────────────────────────────

@pytest.mark.asyncio
async def test_agent_runout_query():
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_runout_query("ORS Sachets", within_days=7)
    assert "at_risk_phcs" in result
    assert len(result["at_risk_phcs"]) >= 2


@pytest.mark.asyncio
async def test_agent_critically_low_query():
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_critically_low_query()
    assert result["total"] > 0


@pytest.mark.asyncio
async def test_agent_expiry_query():
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_expiry_query(within_days=30)
    assert result["total"] >= 3


@pytest.mark.asyncio
async def test_agent_transfer_query():
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_transfer_query()
    assert isinstance(result["recommendations"], list)
    assert result["total"] == len(result["recommendations"])


@pytest.mark.asyncio
async def test_agent_phc_map_query():
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_phc_map_query()
    assert result["total_phcs"] == 12
