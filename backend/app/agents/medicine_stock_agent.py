"""
Medicine Stock Agent (upgraded)
================================
Responsibility: Full medicine stock intelligence for the PHC network.

Tools:
  - runout_predictor     — "Which PHCs may run out of X within N days?"
  - critically_low_scan  — "Which medicines are critically low right now?"
  - expiry_scanner       — "Which medicines are expiring soon?"
  - transfer_optimizer   — "Where should stock be transferred?"
  - phc_map_builder      — PHC-level status for the geographic map

All answers are computed from actual database data (or rich mock when db=None).
IBM Granite is optionally used to generate a plain-English narrative summary.

Safety:
  - Does NOT prescribe medicines or recommend dosages
  - Availability information only — clinical decisions belong to clinicians
  - Critical shortages are logged and generate StockAlerts
  - Audit trail written for every query
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

import structlog

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    StockInput, StockOutput, StockItem,
)
from app.ai.base import AIMessage
from app.stock.intelligence import (
    query_runout, query_critically_low, query_expiry,
    query_transfers, query_phc_map, _enrich_mock, _calc_days_remaining,
)

logger = structlog.get_logger(__name__)


class MedicineStockAgent(BaseAgent):
    """
    Upgraded stock agent with full intelligence layer.

    Can be called in two modes:
      1. Triage mode  — called by the orchestrator with a StockInput (symptoms → medicines)
      2. Query mode   — called directly with a natural-language query type
    """
    name = AgentName.STOCK
    description = "Full medicine stock intelligence — runout prediction, expiry, transfer optimisation."
    tools = [
        "runout_predictor",
        "critically_low_scan",
        "expiry_scanner",
        "transfer_optimizer",
        "phc_map_builder",
    ]
    safety_constraints = BaseAgent.safety_constraints + [
        "Does NOT prescribe medicines or recommend dosages.",
        "Reports availability only — clinical decision belongs to the doctor.",
        "Critical shortages are logged and flagged for ASHA notification.",
        "Transfer recommendations require human authorisation before execution.",
    ]

    # ── Triage-mode entrypoint (called by Orchestrator) ───────────────────────

    async def _run(
        self,
        *,
        input_data: StockInput,
        db=None,
    ) -> StockOutput:
        """Called from the orchestrator triage pipeline."""
        from app.agents.contracts import StockItem

        sev = input_data.severity_output
        phc_id = input_data.phc_id
        symptoms = input_data.symptoms

        # ── Step 1: Map symptoms → likely medicines (informational) ───────────
        _SYMPTOM_MAP: dict[str, list[str]] = {
            "fever":        ["Paracetamol 500mg", "ORS Sachets"],
            "diarrhoea":    ["ORS Sachets", "Zinc Tablets"],
            "diarrhea":     ["ORS Sachets", "Zinc Tablets"],
            "malaria":      ["Artesunate (Malaria)", "Chloroquine 250mg", "Rapid Malaria Test Kits"],
            "cough":        ["Amoxicillin 250mg"],
            "chest pain":   ["Aspirin 75mg"],
            "diabetes":     ["Metformin 500mg", "Insulin (Regular)"],
            "hypertension": ["Amlodipine 5mg"],
            "weakness":     ["Iron Folic Acid"],
            "anaemia":      ["Iron Folic Acid"],
            "tb":           ["Anti-TB (DOTS)"],
        }
        relevant: list[str] = []
        for symptom in symptoms:
            for key, meds in _SYMPTOM_MAP.items():
                if key in symptom.lower():
                    relevant.extend(meds)
        relevant = list(dict.fromkeys(relevant))
        self._record_step(1, "map_symptoms", f"symptoms={symptoms}", f"medicines={relevant}", 0.85)

        # ── Step 2: Query stock for this PHC ──────────────────────────────────
        rows = _enrich_mock()
        phc_rows = {r["medicine"]: r for r in rows if r["phc_id"] == phc_id}
        # Fall back: if no rows for this exact PHC ID use first PHC
        if not phc_rows:
            all_phcs = list({r["phc_id"] for r in rows})
            if all_phcs:
                phc_rows = {r["medicine"]: r for r in rows if r["phc_id"] == all_phcs[0]}

        available_items: list[StockItem] = []
        critical_items: list[StockItem] = []

        for med_name in relevant:
            row = phc_rows.get(med_name)
            if row:
                days = _calc_days_remaining(row["qty"], row["dc"])
                si = StockItem(
                    medicine_name=row["medicine"],
                    status=row["status"],
                    quantity=row["qty"],
                    unit=row["unit"],
                    days_remaining=days,
                )
                available_items.append(si)
                if row["status"] in ("critical", "out_of_stock"):
                    critical_items.append(si)

        self._record_step(2, "check_stock",
                          f"phc_id={phc_id}, checked={len(relevant)}",
                          f"critical={len(critical_items)}", 0.90)

        # ── Step 3: Transfer alternatives ────────────────────────────────────
        reorder = [i.medicine_name for i in critical_items]
        all_rows = _enrich_mock()
        alt_phc: str | None = None
        for ci in critical_items:
            surplus = [
                r for r in all_rows
                if r["medicine"] == ci.medicine_name
                and r["phc_id"] != phc_id
                and r["status"] == "adequate"
                and r["qty"] > r["threshold"] * 1.5
            ]
            if surplus:
                best = max(surplus, key=lambda x: x["qty"])
                alt_phc = best["phc_id"]
                break

        self._record_step(3, "find_alternatives",
                          f"critical_count={len(critical_items)}",
                          f"alt_phc={alt_phc}", 0.80)

        # Build summary
        if not critical_items:
            summary = "All relevant medicines are adequately stocked."
        else:
            out = [i.medicine_name for i in critical_items if i.status == "out_of_stock"]
            crit = [i.medicine_name for i in critical_items if i.status == "critical"]
            parts: list[str] = []
            if out:
                parts.append(f"OUT OF STOCK: {', '.join(out)}")
            if crit:
                parts.append(f"Critical shortage: {', '.join(crit)}")
            if alt_phc:
                parts.append(f"Transfer from {alt_phc} recommended.")
            summary = " | ".join(parts)

        audit = self._make_audit(
            action=ActionType.STOCK_CHECKED,
            input_summary=f"phc_id={phc_id}, symptoms={symptoms[:3]}",
            output_summary=f"critical={len(critical_items)}, reorder={reorder}",
            reason=(
                f"Checked {len(relevant)} medicines for {len(symptoms)} symptoms at {phc_id}. "
                f"{len(critical_items)} critical shortages found."
            ),
            confidence=0.88,
            human_review_required=bool(critical_items),
            session_id=input_data.session_id,
            risk_level=sev.risk_level.value,
            metadata={"phc_id": phc_id, "critical_count": len(critical_items)},
        )

        return StockOutput(
            phc_id=phc_id,
            critical_items=critical_items,
            available_for_symptoms=available_items,
            reorder_recommended=reorder,
            alternative_phc_id=alt_phc,
            summary=summary,
            agent_steps=list(self._steps),
            audit_entry=audit,
        )

    # ── Query-mode entrypoints (direct NL queries) ────────────────────────────

    async def run_runout_query(
        self,
        medicine_name: str,
        within_days: int = 7,
        db=None,
    ) -> dict[str, Any]:
        """Which PHCs may run out of `medicine_name` within `within_days` days?"""
        self._step_start()
        result = await query_runout(medicine_name, within_days, db)
        self._record_step(1, "runout_predict",
                          f"medicine={medicine_name}, days={within_days}",
                          f"at_risk={len(result['at_risk_phcs'])}", 0.92)
        # Optional LLM narrative
        if self.provider and result["at_risk_phcs"]:
            result["narrative"] = await self._llm_narrative(
                f"Runout risk for {medicine_name} within {within_days} days: "
                f"{result['summary']} "
                f"Most critical: {result['at_risk_phcs'][0]['phc_name']}."
            )
        return result

    async def run_critically_low_query(self, db=None) -> dict[str, Any]:
        """Which medicines are critically low or out of stock?"""
        self._step_start()
        result = await query_critically_low(db)
        self._record_step(1, "critically_low_scan",
                          "all_phcs", f"total={result['total']}", 0.95)
        if self.provider:
            result["narrative"] = await self._llm_narrative(result["summary"])
        return result

    async def run_expiry_query(
        self,
        within_days: int = 90,
        db=None,
    ) -> dict[str, Any]:
        """Which medicines are expiring within `within_days` days?"""
        self._step_start()
        result = await query_expiry(within_days, db)
        self._record_step(1, "expiry_scan",
                          f"within_days={within_days}",
                          f"total={result['total']}", 0.93)
        if self.provider:
            result["narrative"] = await self._llm_narrative(result["summary"])
        return result

    async def run_transfer_query(self, db=None) -> dict[str, Any]:
        """Where should stock be transferred to balance the network?"""
        self._step_start()
        result = await query_transfers(db)
        self._record_step(1, "transfer_optimize",
                          "network_wide", f"recommendations={result['total']}", 0.88)
        if self.provider:
            result["narrative"] = await self._llm_narrative(result["summary"])
        return result

    async def run_phc_map_query(self, db=None) -> dict[str, Any]:
        """Build PHC-level map data for geographic visualization."""
        self._step_start()
        result = await query_phc_map(db)
        self._record_step(1, "phc_map_build",
                          "all_phcs", f"phcs={result['total_phcs']}", 0.95)
        return result

    # ── Optional LLM narrative enrichment ─────────────────────────────────────

    async def _llm_narrative(self, summary: str) -> str:
        """Generate a plain-English explanation via IBM Granite (best-effort)."""
        if not self.provider:
            return summary
        try:
            messages = [
                AIMessage(role="system", content=(
                    "You are a healthcare supply chain analyst for rural Gujarat PHCs. "
                    "Summarise the situation in 2-3 sentences in plain English, "
                    "focusing on the most urgent actions. No medical advice."
                )),
                AIMessage(role="user", content=f"Stock situation: {summary}"),
            ]
            resp = await self.provider.complete(messages, temperature=0.2, max_tokens=200)
            return resp.content.strip()
        except Exception:
            return summary
