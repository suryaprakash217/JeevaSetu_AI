"""
Stock Intelligence Service
==========================
Answers four operational queries directly from the database:

  1. runout_query    — "Which PHCs may run out of ORS within 7 days?"
  2. critically_low  — "Which medicines are critically low?"
  3. expiry_query    — "Which medicines are expiring soon?"
  4. transfer_query  — "Where should stock be transferred?"

All queries run against live DB data (or the rich mock dataset when db=None).
Results are deterministic — no LLM calls in this layer.
The MedicineStockAgent calls these functions and optionally enriches with IBM Granite.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone, timedelta
from typing import Any

import structlog

logger = structlog.get_logger(__name__)

# ── Rich mock dataset ─────────────────────────────────────────────────────────
# 12 Gujarat PHCs with realistic inventory, consumption, and expiry data.
# Mirrors the real DB schema so tests run offline.

_MOCK_PHCS: list[dict[str, Any]] = [
    {"id": "phc-vagad",     "name": "PHC Vagad",       "district": "Tapi",     "lat": 21.24, "lng": 73.27},
    {"id": "phc-rajpipla",  "name": "PHC Rajpipla",    "district": "Narmada",  "lat": 21.87, "lng": 73.50},
    {"id": "phc-limkheda",  "name": "PHC Limkheda",    "district": "Dahod",    "lat": 22.83, "lng": 74.01},
    {"id": "phc-nizar",     "name": "PHC Nizar",       "district": "Narmada",  "lat": 21.91, "lng": 73.61},
    {"id": "phc-songadh",   "name": "PHC Songadh",     "district": "Tapi",     "lat": 21.17, "lng": 73.59},
    {"id": "phc-vyara",     "name": "PHC Vyara",       "district": "Tapi",     "lat": 21.11, "lng": 73.39},
    {"id": "phc-mandvi",    "name": "PHC Mandvi",      "district": "Surat",    "lat": 21.27, "lng": 73.27},
    {"id": "phc-dediapada", "name": "PHC Dediapada",   "district": "Narmada",  "lat": 21.69, "lng": 73.58},
    {"id": "phc-zankhvav",  "name": "PHC Zankhvav",    "district": "Bharuch",  "lat": 21.71, "lng": 73.26},
    {"id": "phc-netrang",   "name": "PHC Netrang",     "district": "Bharuch",  "lat": 21.61, "lng": 73.44},
    {"id": "phc-garudeshwar","name": "PHC Garudeshwar","district": "Narmada",  "lat": 21.88, "lng": 73.65},
    {"id": "phc-vansda",    "name": "PHC Vansda",      "district": "Navsari",  "lat": 20.77, "lng": 73.49},
]

_NOW = datetime.now(timezone.utc)

def _days_from_now(d: int) -> datetime:
    return _NOW + timedelta(days=d)

def _iso(dt: datetime) -> str:
    return dt.date().isoformat()

# Each inventory row: phc_id, medicine_name, qty, unit, threshold, daily_consumption, expiry_days, status
_MOCK_INVENTORY: list[dict[str, Any]] = [
    # PHC Vagad
    {"phc_id": "phc-vagad",     "medicine": "ORS Sachets",           "qty": 18,  "unit": "sachets", "threshold": 150, "dc": 6.0,  "expiry_days": 180, "status": "critical"},
    {"phc_id": "phc-vagad",     "medicine": "Paracetamol 500mg",     "qty": 420, "unit": "tablets", "threshold": 100, "dc": 14.0, "expiry_days": 365, "status": "adequate"},
    {"phc_id": "phc-vagad",     "medicine": "Iron Folic Acid",       "qty": 9,   "unit": "tablets", "threshold": 200, "dc": 12.0, "expiry_days": 25,  "status": "critical"},
    {"phc_id": "phc-vagad",     "medicine": "Artesunate (Malaria)",  "qty": 6,   "unit": "vials",   "threshold": 40,  "dc": 2.0,  "expiry_days": 60,  "status": "critical"},
    {"phc_id": "phc-vagad",     "medicine": "Metformin 500mg",       "qty": 0,   "unit": "tablets", "threshold": 60,  "dc": 4.0,  "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-vagad",     "medicine": "Amoxicillin 250mg",     "qty": 110, "unit": "tablets", "threshold": 80,  "dc": 8.0,  "expiry_days": 90,  "status": "adequate"},
    {"phc_id": "phc-vagad",     "medicine": "Aspirin 75mg",          "qty": 0,   "unit": "tablets", "threshold": 50,  "dc": 3.0,  "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-vagad",     "medicine": "Insulin (Regular)",     "qty": 4,   "unit": "vials",   "threshold": 20,  "dc": 1.5,  "expiry_days": 20,  "status": "critical"},

    # PHC Rajpipla
    {"phc_id": "phc-rajpipla",  "medicine": "ORS Sachets",           "qty": 5,   "unit": "sachets", "threshold": 150, "dc": 7.0,  "expiry_days": 120, "status": "critical"},
    {"phc_id": "phc-rajpipla",  "medicine": "Paracetamol 500mg",     "qty": 85,  "unit": "tablets", "threshold": 100, "dc": 12.0, "expiry_days": 200, "status": "low"},
    {"phc_id": "phc-rajpipla",  "medicine": "Iron Folic Acid",       "qty": 280, "unit": "tablets", "threshold": 200, "dc": 10.0, "expiry_days": 270, "status": "adequate"},
    {"phc_id": "phc-rajpipla",  "medicine": "Artesunate (Malaria)",  "qty": 62,  "unit": "vials",   "threshold": 40,  "dc": 2.5,  "expiry_days": 300, "status": "adequate"},
    {"phc_id": "phc-rajpipla",  "medicine": "Metformin 500mg",       "qty": 150, "unit": "tablets", "threshold": 60,  "dc": 5.0,  "expiry_days": 180, "status": "adequate"},
    {"phc_id": "phc-rajpipla",  "medicine": "Amoxicillin 250mg",     "qty": 40,  "unit": "tablets", "threshold": 80,  "dc": 6.0,  "expiry_days": 45,  "status": "low"},
    {"phc_id": "phc-rajpipla",  "medicine": "Amlodipine 5mg",        "qty": 22,  "unit": "tablets", "threshold": 50,  "dc": 3.0,  "expiry_days": 15,  "status": "critical"},

    # PHC Limkheda
    {"phc_id": "phc-limkheda",  "medicine": "ORS Sachets",           "qty": 200, "unit": "sachets", "threshold": 150, "dc": 9.0,  "expiry_days": 400, "status": "adequate"},
    {"phc_id": "phc-limkheda",  "medicine": "Paracetamol 500mg",     "qty": 55,  "unit": "tablets", "threshold": 100, "dc": 8.0,  "expiry_days": 150, "status": "low"},
    {"phc_id": "phc-limkheda",  "medicine": "Iron Folic Acid",       "qty": 18,  "unit": "tablets", "threshold": 200, "dc": 11.0, "expiry_days": 50,  "status": "critical"},
    {"phc_id": "phc-limkheda",  "medicine": "Metformin 500mg",       "qty": 0,   "unit": "tablets", "threshold": 60,  "dc": 3.0,  "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-limkheda",  "medicine": "Rapid Malaria Test Kits","qty": 3,  "unit": "kits",    "threshold": 25,  "dc": 1.5,  "expiry_days": 30,  "status": "critical"},

    # PHC Nizar
    {"phc_id": "phc-nizar",     "medicine": "ORS Sachets",           "qty": 95,  "unit": "sachets", "threshold": 150, "dc": 8.0,  "expiry_days": 300, "status": "low"},
    {"phc_id": "phc-nizar",     "medicine": "Paracetamol 500mg",     "qty": 310, "unit": "tablets", "threshold": 100, "dc": 10.0, "expiry_days": 400, "status": "adequate"},
    {"phc_id": "phc-nizar",     "medicine": "Insulin (Regular)",     "qty": 0,   "unit": "vials",   "threshold": 20,  "dc": 1.0,  "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-nizar",     "medicine": "Anti-TB (DOTS)",        "qty": 28,  "unit": "kits",    "threshold": 30,  "dc": 1.0,  "expiry_days": 200, "status": "low"},

    # PHC Songadh
    {"phc_id": "phc-songadh",   "medicine": "ORS Sachets",           "qty": 12,  "unit": "sachets", "threshold": 150, "dc": 5.0,  "expiry_days": 90,  "status": "critical"},
    {"phc_id": "phc-songadh",   "medicine": "Paracetamol 500mg",     "qty": 180, "unit": "tablets", "threshold": 100, "dc": 9.0,  "expiry_days": 300, "status": "adequate"},
    {"phc_id": "phc-songadh",   "medicine": "Artesunate (Malaria)",  "qty": 55,  "unit": "vials",   "threshold": 40,  "dc": 3.0,  "expiry_days": 180, "status": "adequate"},
    {"phc_id": "phc-songadh",   "medicine": "Iron Folic Acid",       "qty": 350, "unit": "tablets", "threshold": 200, "dc": 14.0, "expiry_days": 330, "status": "adequate"},

    # PHC Vyara
    {"phc_id": "phc-vyara",     "medicine": "ORS Sachets",           "qty": 0,   "unit": "sachets", "threshold": 150, "dc": 10.0, "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-vyara",     "medicine": "Paracetamol 500mg",     "qty": 240, "unit": "tablets", "threshold": 100, "dc": 11.0, "expiry_days": 280, "status": "adequate"},
    {"phc_id": "phc-vyara",     "medicine": "Metformin 500mg",       "qty": 35,  "unit": "tablets", "threshold": 60,  "dc": 4.5,  "expiry_days": 60,  "status": "low"},
    {"phc_id": "phc-vyara",     "medicine": "Chloroquine 250mg",     "qty": 0,   "unit": "tablets", "threshold": 50,  "dc": 2.0,  "expiry_days": None,"status": "out_of_stock"},

    # PHC Mandvi
    {"phc_id": "phc-mandvi",    "medicine": "ORS Sachets",           "qty": 75,  "unit": "sachets", "threshold": 150, "dc": 12.0, "expiry_days": 22,  "status": "low"},
    {"phc_id": "phc-mandvi",    "medicine": "Iron Folic Acid",       "qty": 420, "unit": "tablets", "threshold": 200, "dc": 15.0, "expiry_days": 410, "status": "adequate"},
    {"phc_id": "phc-mandvi",    "medicine": "Amoxicillin 250mg",     "qty": 5,   "unit": "tablets", "threshold": 80,  "dc": 7.0,  "expiry_days": 5,   "status": "critical"},
    {"phc_id": "phc-mandvi",    "medicine": "Amlodipine 5mg",        "qty": 160, "unit": "tablets", "threshold": 50,  "dc": 5.0,  "expiry_days": 365, "status": "adequate"},

    # PHC Dediapada
    {"phc_id": "phc-dediapada", "medicine": "ORS Sachets",           "qty": 44,  "unit": "sachets", "threshold": 150, "dc": 6.5,  "expiry_days": 200, "status": "critical"},
    {"phc_id": "phc-dediapada", "medicine": "Artesunate (Malaria)",  "qty": 3,   "unit": "vials",   "threshold": 40,  "dc": 2.0,  "expiry_days": 40,  "status": "critical"},
    {"phc_id": "phc-dediapada", "medicine": "Paracetamol 500mg",     "qty": 500, "unit": "tablets", "threshold": 100, "dc": 10.0, "expiry_days": 500, "status": "adequate"},
    {"phc_id": "phc-dediapada", "medicine": "Iron Folic Acid",       "qty": 0,   "unit": "tablets", "threshold": 200, "dc": 9.0,  "expiry_days": None,"status": "out_of_stock"},

    # PHC Zankhvav
    {"phc_id": "phc-zankhvav",  "medicine": "ORS Sachets",           "qty": 250, "unit": "sachets", "threshold": 150, "dc": 7.0,  "expiry_days": 350, "status": "adequate"},
    {"phc_id": "phc-zankhvav",  "medicine": "Metformin 500mg",       "qty": 110, "unit": "tablets", "threshold": 60,  "dc": 5.0,  "expiry_days": 200, "status": "adequate"},
    {"phc_id": "phc-zankhvav",  "medicine": "Insulin (Regular)",     "qty": 35,  "unit": "vials",   "threshold": 20,  "dc": 1.8,  "expiry_days": 90,  "status": "adequate"},
    {"phc_id": "phc-zankhvav",  "medicine": "Iron Folic Acid",       "qty": 14,  "unit": "tablets", "threshold": 200, "dc": 10.0, "expiry_days": 28,  "status": "critical"},

    # PHC Netrang
    {"phc_id": "phc-netrang",   "medicine": "ORS Sachets",           "qty": 88,  "unit": "sachets", "threshold": 150, "dc": 8.5,  "expiry_days": 180, "status": "low"},
    {"phc_id": "phc-netrang",   "medicine": "Paracetamol 500mg",     "qty": 400, "unit": "tablets", "threshold": 100, "dc": 13.0, "expiry_days": 420, "status": "adequate"},
    {"phc_id": "phc-netrang",   "medicine": "Rapid Malaria Test Kits","qty": 18, "unit": "kits",    "threshold": 25,  "dc": 2.0,  "expiry_days": 45,  "status": "low"},

    # PHC Garudeshwar
    {"phc_id": "phc-garudeshwar","medicine": "ORS Sachets",          "qty": 130, "unit": "sachets", "threshold": 150, "dc": 9.0,  "expiry_days": 300, "status": "low"},
    {"phc_id": "phc-garudeshwar","medicine": "Artesunate (Malaria)", "qty": 88,  "unit": "vials",   "threshold": 40,  "dc": 3.5,  "expiry_days": 250, "status": "adequate"},
    {"phc_id": "phc-garudeshwar","medicine": "Metformin 500mg",      "qty": 0,   "unit": "tablets", "threshold": 60,  "dc": 4.0,  "expiry_days": None,"status": "out_of_stock"},
    {"phc_id": "phc-garudeshwar","medicine": "Anti-TB (DOTS)",       "qty": 55,  "unit": "kits",    "threshold": 30,  "dc": 1.5,  "expiry_days": 400, "status": "adequate"},

    # PHC Vansda
    {"phc_id": "phc-vansda",    "medicine": "ORS Sachets",           "qty": 320, "unit": "sachets", "threshold": 150, "dc": 11.0, "expiry_days": 380, "status": "adequate"},
    {"phc_id": "phc-vansda",    "medicine": "Iron Folic Acid",       "qty": 310, "unit": "tablets", "threshold": 200, "dc": 13.0, "expiry_days": 360, "status": "adequate"},
    {"phc_id": "phc-vansda",    "medicine": "Insulin (Regular)",     "qty": 8,   "unit": "vials",   "threshold": 20,  "dc": 1.2,  "expiry_days": 12,  "status": "critical"},
    {"phc_id": "phc-vansda",    "medicine": "Amoxicillin 250mg",     "qty": 195, "unit": "tablets", "threshold": 80,  "dc": 9.0,  "expiry_days": 300, "status": "adequate"},
]

_PHC_MAP: dict[str, dict] = {p["id"]: p for p in _MOCK_PHCS}


def _calc_days_remaining(qty: int, dc: float) -> int | None:
    if dc <= 0:
        return None
    if qty <= 0:
        return 0
    return int(math.floor(qty / dc))


def _calc_runout_date(qty: int, dc: float) -> datetime | None:
    days = _calc_days_remaining(qty, dc)
    if days is None:
        return None
    return _NOW + timedelta(days=days)


# ── DB helpers ────────────────────────────────────────────────────────────────

async def _load_inventory_from_db(db) -> list[dict[str, Any]]:
    """Load full inventory with PHC info from the database."""
    try:
        from sqlalchemy import select, and_
        from app.models import Inventory, PHC

        rows = (await db.execute(
            select(Inventory, PHC)
            .join(PHC, Inventory.phc_id == PHC.id)
        )).all()

        result = []
        for inv, phc in rows:
            expiry_days = None
            if inv.expiry_date:
                expiry_days = (inv.expiry_date.replace(tzinfo=timezone.utc) - _NOW).days
            result.append({
                "phc_id": phc.id,
                "phc_name": phc.name,
                "district": phc.district,
                "lat": phc.latitude,
                "lng": phc.longitude,
                "medicine": inv.medicine_name,
                "qty": inv.quantity,
                "unit": inv.unit,
                "threshold": inv.reorder_threshold,
                "dc": inv.daily_consumption,
                "expiry_days": expiry_days,
                "status": inv.status.value if hasattr(inv.status, "value") else str(inv.status),
            })
        return result
    except Exception as exc:
        logger.warning("stock_intelligence.db_load_failed", error=str(exc))
        return []


def _enrich_mock() -> list[dict[str, Any]]:
    """Enrich mock inventory with PHC info."""
    enriched = []
    for row in _MOCK_INVENTORY:
        phc = _PHC_MAP.get(row["phc_id"], {})
        enriched.append({
            **row,
            "phc_name": phc.get("name", row["phc_id"]),
            "district": phc.get("district", "Unknown"),
            "lat": phc.get("lat"),
            "lng": phc.get("lng"),
        })
    return enriched


# ── Query 1: Runout prediction ────────────────────────────────────────────────

async def query_runout(
    medicine_name: str,
    within_days: int,
    db=None,
) -> dict[str, Any]:
    """
    Which PHCs may run out of `medicine_name` within `within_days` days?
    Computed from quantity / daily_consumption.
    """
    rows = await _load_inventory_from_db(db) if db else _enrich_mock()

    # Normalise medicine name search (case-insensitive substring)
    name_lower = medicine_name.lower()
    matched = [r for r in rows if name_lower in r["medicine"].lower()]

    at_risk = []
    for row in matched:
        days = _calc_days_remaining(row["qty"], row["dc"])
        if days is not None and days <= within_days:
            runout_dt = _calc_runout_date(row["qty"], row["dc"])
            at_risk.append({
                "phc_id": row["phc_id"],
                "phc_name": row["phc_name"],
                "district": row["district"],
                "medicine_name": row["medicine"],
                "quantity": row["qty"],
                "unit": row["unit"],
                "daily_consumption": row["dc"],
                "days_remaining": days,
                "predicted_runout_date": _iso(runout_dt) if runout_dt else "already out",
                "status": row["status"],
            })

    at_risk.sort(key=lambda x: x["days_remaining"])

    n = len(at_risk)
    already_out = [r for r in at_risk if r["days_remaining"] == 0]
    count_txt = f"{n} PHC{'s' if n != 1 else ''}"
    if n == 0:
        summary = f"No PHCs are at risk of running out of {medicine_name} within {within_days} days."
    else:
        out_txt = f" ({len(already_out)} already out of stock)" if already_out else ""
        summary = (
            f"{count_txt} may run out of {medicine_name} within {within_days} days{out_txt}. "
            f"Most critical: {at_risk[0]['phc_name']} ({at_risk[0]['days_remaining']} days remaining)."
        )

    return {
        "medicine": medicine_name,
        "within_days": within_days,
        "at_risk_phcs": at_risk,
        "summary": summary,
        "generated_at": _NOW,
    }


# ── Query 2: Critically low across all PHCs ───────────────────────────────────

async def query_critically_low(db=None) -> dict[str, Any]:
    """
    Which medicines are critically low or out of stock across all PHCs?
    """
    rows = await _load_inventory_from_db(db) if db else _enrich_mock()

    items = []
    for row in rows:
        if row["status"] in ("critical", "out_of_stock"):
            days = _calc_days_remaining(row["qty"], row["dc"])
            items.append({
                "phc_id": row["phc_id"],
                "phc_name": row["phc_name"],
                "district": row["district"],
                "medicine_name": row["medicine"],
                "quantity": row["qty"],
                "unit": row["unit"],
                "reorder_threshold": row["threshold"],
                "status": row["status"],
                "days_remaining": days,
            })

    # Sort: out_of_stock first, then by days_remaining ascending
    items.sort(key=lambda x: (x["status"] != "out_of_stock", x["days_remaining"] or 9999))

    out_count = sum(1 for i in items if i["status"] == "out_of_stock")
    crit_count = sum(1 for i in items if i["status"] == "critical")

    summary = (
        f"{len(items)} critically low medicine records across all PHCs. "
        f"{out_count} out of stock, {crit_count} critical."
    )

    return {
        "total": len(items),
        "items": items,
        "summary": summary,
        "generated_at": _NOW,
    }


# ── Query 3: Expiry risk ──────────────────────────────────────────────────────

async def query_expiry(within_days: int, db=None) -> dict[str, Any]:
    """
    Which medicines are expiring within `within_days` days (or already expired)?
    """
    rows = await _load_inventory_from_db(db) if db else _enrich_mock()

    items = []
    for row in rows:
        if row.get("expiry_days") is None:
            continue
        ed = row["expiry_days"]
        if ed <= within_days:
            if ed < 0:
                urgency = "expired"
            elif ed <= 30:
                urgency = "critical"
            else:
                urgency = "warning"
            expiry_dt = _NOW + timedelta(days=ed)
            items.append({
                "phc_id": row["phc_id"],
                "phc_name": row["phc_name"],
                "district": row["district"],
                "medicine_name": row["medicine"],
                "quantity": row["qty"],
                "unit": row["unit"],
                "expiry_date": _iso(expiry_dt),
                "days_until_expiry": ed,
                "urgency": urgency,
            })

    items.sort(key=lambda x: x["days_until_expiry"])

    expired = [i for i in items if i["urgency"] == "expired"]
    critical = [i for i in items if i["urgency"] == "critical"]
    warning = [i for i in items if i["urgency"] == "warning"]

    if not items:
        summary = f"No medicines expiring within {within_days} days."
    else:
        parts = []
        if expired:
            parts.append(f"{len(expired)} already expired")
        if critical:
            parts.append(f"{len(critical)} expiring within 30 days")
        if warning:
            parts.append(f"{len(warning)} expiring within {within_days} days")
        summary = f"{len(items)} expiry risks: {', '.join(parts)}."

    return {
        "within_days": within_days,
        "total": len(items),
        "items": items,
        "summary": summary,
        "generated_at": _NOW,
    }


# ── Query 4: Transfer recommendations ────────────────────────────────────────

async def query_transfers(db=None) -> dict[str, Any]:
    """
    Where should stock be transferred?
    Matches PHCs with surplus (adequate + qty > 2× threshold) to PHCs in shortage.
    """
    rows = await _load_inventory_from_db(db) if db else _enrich_mock()

    # Group by medicine
    by_medicine: dict[str, list[dict]] = {}
    for row in rows:
        by_medicine.setdefault(row["medicine"], []).append(row)

    recommendations = []
    for medicine, phc_rows in by_medicine.items():
        surplus = [
            r for r in phc_rows
            if r["status"] == "adequate" and r["qty"] > r["threshold"] * 2
        ]
        deficit = [
            r for r in phc_rows
            if r["status"] in ("critical", "out_of_stock")
        ]

        for def_row in deficit:
            if not surplus:
                continue
            # Pick surplus PHC with highest quantity
            donor = max(surplus, key=lambda x: x["qty"])
            # Transfer up to half of donor surplus above threshold
            available = donor["qty"] - donor["threshold"]
            transfer_qty = max(1, int(available * 0.4))
            days = _calc_days_remaining(def_row["qty"], def_row["dc"])

            recommendations.append({
                "medicine_name": medicine,
                "from_phc_id": donor["phc_id"],
                "from_phc_name": donor["phc_name"],
                "from_district": donor["district"],
                "from_quantity": donor["qty"],
                "to_phc_id": def_row["phc_id"],
                "to_phc_name": def_row["phc_name"],
                "to_district": def_row["district"],
                "to_quantity": def_row["qty"],
                "to_days_remaining": days,
                "recommended_transfer_qty": transfer_qty,
                "reason": (
                    f"{def_row['phc_name']} has {def_row['qty']} {def_row['unit']} "
                    f"({def_row['status']}); {donor['phc_name']} has surplus "
                    f"({donor['qty']} units, {donor['qty'] - donor['threshold']} above threshold)."
                ),
            })

    # Sort by urgency: out_of_stock first, then by to_days_remaining
    recommendations.sort(key=lambda x: (
        x["to_days_remaining"] if x["to_days_remaining"] is not None else 9999
    ))

    summary = (
        f"{len(recommendations)} transfer recommendations identified. "
        f"Urgent: {sum(1 for r in recommendations if r['to_days_remaining'] == 0 or r['to_days_remaining'] is None)} out-of-stock transfers."
        if recommendations
        else "No transfer recommendations — stock distribution is balanced."
    )

    return {
        "total": len(recommendations),
        "recommendations": recommendations,
        "summary": summary,
        "generated_at": _NOW,
    }


# ── PHC map ───────────────────────────────────────────────────────────────────

async def query_phc_map(db=None) -> dict[str, Any]:
    """
    PHC-level summary for the geographic availability map.
    Each PHC gets an overall_status = green | yellow | orange | red.
    """
    rows = await _load_inventory_from_db(db) if db else _enrich_mock()

    phc_agg: dict[str, dict[str, Any]] = {}
    for row in rows:
        pid = row["phc_id"]
        if pid not in phc_agg:
            phc = _PHC_MAP.get(pid, {})
            phc_agg[pid] = {
                "phc_id": pid,
                "phc_name": row["phc_name"],
                "district": row["district"],
                "latitude": row.get("lat"),
                "longitude": row.get("lng"),
                "total_medicines": 0,
                "adequate": 0, "low": 0, "critical": 0, "out_of_stock": 0,
                "active_alerts": 0,
            }
        agg = phc_agg[pid]
        agg["total_medicines"] += 1
        status = row["status"]
        if status == "adequate":
            agg["adequate"] += 1
        elif status == "low":
            agg["low"] += 1
        elif status == "critical":
            agg["critical"] += 1
            agg["active_alerts"] += 1
        elif status == "out_of_stock":
            agg["out_of_stock"] += 1
            agg["active_alerts"] += 1

    for agg in phc_agg.values():
        t = agg["total_medicines"]
        if t == 0:
            agg["overall_status"] = "green"
        else:
            out_pct = agg["out_of_stock"] / t
            crit_pct = (agg["critical"] + agg["out_of_stock"]) / t
            low_pct  = (agg["low"] + agg["critical"] + agg["out_of_stock"]) / t
            if out_pct > 0.2 or crit_pct > 0.3:
                agg["overall_status"] = "red"
            elif crit_pct > 0.15 or low_pct > 0.4:
                agg["overall_status"] = "orange"
            elif low_pct > 0.2:
                agg["overall_status"] = "yellow"
            else:
                agg["overall_status"] = "green"

    phcs = sorted(phc_agg.values(), key=lambda x: x["phc_name"])
    phcs_with_critical = sum(
        1 for p in phcs if p["overall_status"] in ("red", "orange")
    )

    return {
        "phcs": phcs,
        "generated_at": _NOW,
        "total_phcs": len(phcs),
        "phcs_with_critical": phcs_with_critical,
    }
