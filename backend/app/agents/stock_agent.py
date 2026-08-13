"""
Agent 4: Medicine Stock Agent

Responsibility: Check PHC medicine availability relevant to patient symptoms.
Identifies critical shortages and suggests alternative PHCs with stock.

Tools:
  - stock_checker (queries inventory table)
  - medicine_mapper (maps symptoms → likely needed medicines)
  - alternative_phc_finder (finds nearest PHC with adequate stock)

Safety:
  - Does NOT prescribe specific medicines or dosages
  - Provides availability information only — not medical advice
  - Critical shortages are escalated to ASHA and command center
"""
from __future__ import annotations

from typing import Any

import structlog
from sqlalchemy import select

from app.agents.base import BaseAgent
from app.agents.contracts import (
    AgentName, ActionType, RiskLevel,
    StockInput, StockOutput, StockItem,
)

logger = structlog.get_logger(__name__)

# Symptom → commonly stocked medicines mapping (informational, not prescriptive)
_SYMPTOM_MEDICINE_MAP: dict[str, list[str]] = {
    "fever":         ["Paracetamol 500mg", "ORS Sachets"],
    "diarrhoea":     ["ORS Sachets", "Zinc Tablets"],
    "diarrhea":      ["ORS Sachets", "Zinc Tablets"],
    "malaria":       ["Artesunate (Malaria)", "Chloroquine 250mg", "Rapid Malaria Test Kits"],
    "cough":         ["Amoxicillin 250mg"],
    "chest pain":    ["Aspirin 75mg"],
    "diabetes":      ["Metformin 500mg", "Insulin (Regular)"],
    "hypertension":  ["Amlodipine 5mg"],
    "weakness":      ["Iron Folic Acid"],
    "anaemia":       ["Iron Folic Acid"],
    "tb":            ["Anti-TB (DOTS)"],
}

# Mock inventory snapshot (real impl queries DB)
_MOCK_INVENTORY: list[dict[str, Any]] = [
    {"name": "Paracetamol 500mg",       "qty": 450, "threshold": 100, "unit": "tablets", "status": "adequate"},
    {"name": "ORS Sachets",             "qty": 38,  "threshold": 150, "unit": "sachets",  "status": "critical"},
    {"name": "Amoxicillin 250mg",       "qty": 95,  "threshold": 80,  "unit": "tablets", "status": "adequate"},
    {"name": "Iron Folic Acid",         "qty": 12,  "threshold": 200, "unit": "tablets", "status": "critical"},
    {"name": "Metformin 500mg",         "qty": 0,   "threshold": 60,  "unit": "tablets", "status": "out_of_stock"},
    {"name": "Amlodipine 5mg",          "qty": 45,  "threshold": 50,  "unit": "tablets", "status": "low"},
    {"name": "Artesunate (Malaria)",    "qty": 8,   "threshold": 40,  "unit": "vials",   "status": "critical"},
    {"name": "Chloroquine 250mg",       "qty": 0,   "threshold": 50,  "unit": "tablets", "status": "out_of_stock"},
    {"name": "Rapid Malaria Test Kits", "qty": 3,   "threshold": 25,  "unit": "kits",    "status": "critical"},
    {"name": "Insulin (Regular)",       "qty": 6,   "threshold": 20,  "unit": "vials",   "status": "critical"},
    {"name": "Anti-TB (DOTS)",          "qty": 22,  "threshold": 30,  "unit": "kits",    "status": "low"},
    {"name": "Aspirin 75mg",            "qty": 0,   "threshold": 50,  "unit": "tablets", "status": "out_of_stock"},
]


def _days_remaining(item: dict) -> int | None:
    """Rough estimate: assumes 5 units consumed per day."""
    if item["qty"] == 0:
        return 0
    return item["qty"] // 5


async def _query_inventory(
    db, phc_id: str, medicine_names: list[str]
) -> dict[str, dict[str, Any]]:
    """
    Query inventory from the database for the given PHC and medicine list.
    Falls back to the mock snapshot if DB is unavailable or empty.
    """
    if db is None:
        return {item["name"]: item for item in _MOCK_INVENTORY}

    try:
        from app.models import Inventory as InventoryModel
        q = (
            select(InventoryModel)
            .where(InventoryModel.phc_id == phc_id)
        )
        if medicine_names:
            q = q.where(InventoryModel.medicine_name.in_(medicine_names))

        rows = (await db.execute(q)).scalars().all()
        if not rows:
            return {item["name"]: item for item in _MOCK_INVENTORY}

        return {
            row.medicine_name: {
                "name": row.medicine_name,
                "qty": row.quantity,
                "unit": row.unit,
                "threshold": row.reorder_threshold,
                "status": row.status.value if hasattr(row.status, "value") else str(row.status),
            }
            for row in rows
        }
    except Exception as exc:
        logger.warning("stock_agent.db_lookup_failed", error=str(exc))
        return {item["name"]: item for item in _MOCK_INVENTORY}


class StockAgent(BaseAgent):
    name = AgentName.STOCK
    description = "Checks PHC medicine availability relevant to patient symptoms."
    tools = ["stock_checker", "medicine_mapper", "alternative_phc_finder"]
    safety_constraints = BaseAgent.safety_constraints + [
        "Does NOT prescribe medicines or recommend dosages.",
        "Reports availability only — clinical decision belongs to the doctor.",
        "Critical shortages are logged and flagged for ASHA notification.",
    ]

    async def _run(
        self,
        *,
        input_data: StockInput,
        db=None,
    ) -> StockOutput:

        sev = input_data.severity_output
        phc_id = input_data.phc_id
        symptoms = input_data.symptoms

        # ── Step 1: Map symptoms to medicines ─────────────────────────────────
        relevant_medicines: list[str] = []
        for symptom in symptoms:
            for key, meds in _SYMPTOM_MEDICINE_MAP.items():
                if key in symptom.lower():
                    relevant_medicines.extend(meds)
        relevant_medicines = list(dict.fromkeys(relevant_medicines))  # dedup
        self._record_step(1, "map_symptoms_to_medicines",
                          f"symptoms={symptoms}",
                          f"relevant_medicines={relevant_medicines}", 0.85)

        # ── Step 2: Check stock for relevant medicines (DB → mock fallback) ───
        inventory_map = await _query_inventory(db, phc_id, relevant_medicines)
        available_items: list[StockItem] = []
        critical_items: list[StockItem] = []

        for med_name in relevant_medicines:
            item = inventory_map.get(med_name)
            if item:
                stock_item = StockItem(
                    medicine_name=item["name"],
                    status=item["status"],
                    quantity=item["qty"],
                    unit=item["unit"],
                    days_remaining=_days_remaining(item),
                )
                available_items.append(stock_item)
                if item["status"] in ("critical", "out_of_stock"):
                    critical_items.append(stock_item)

        self._record_step(2, "check_stock",
                          f"phc_id={phc_id}, medicines_checked={len(relevant_medicines)}",
                          f"critical={len(critical_items)}", 0.90)

        # ── Step 3: Identify reorder recommendations ──────────────────────────
        reorder = [i.medicine_name for i in critical_items]
        # Nearest alternative PHC (mock — real impl uses spatial query)
        alt_phc = "phc-3" if critical_items else None

        self._record_step(3, "find_alternatives",
                          f"critical_count={len(critical_items)}",
                          f"reorder={reorder}, alt_phc={alt_phc}", 0.80)

        summary_parts = []
        if not critical_items:
            summary_parts.append("All relevant medicines are adequately stocked.")
        else:
            out = [i.medicine_name for i in critical_items if i.status == "out_of_stock"]
            crit = [i.medicine_name for i in critical_items if i.status == "critical"]
            if out:
                summary_parts.append(f"OUT OF STOCK: {', '.join(out)}")
            if crit:
                summary_parts.append(f"Critical shortage: {', '.join(crit)}")
            summary_parts.append("Alternative PHC may have stock — ASHA worker to verify.")

        audit = self._make_audit(
            action=ActionType.STOCK_CHECKED,
            input_summary=f"phc_id={phc_id}, symptoms={symptoms[:3]}",
            output_summary=f"critical={len(critical_items)}, reorder={reorder}",
            reason=(
                f"Checked {len(relevant_medicines)} medicines for {len(symptoms)} symptoms. "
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
            summary=" | ".join(summary_parts) if summary_parts else "Stock adequate.",
            agent_steps=list(self._steps),
            audit_entry=audit,
        )
