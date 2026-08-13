"""
Seed script — Gujarat PHC medicine inventory
=============================================
Populates the database with 12 realistic PHCs and medicine inventory records
for the JeevaSetu prototype. Safe to run multiple times (upserts).

Usage:
  cd backend
  python -m scripts.seed_stock
"""
from __future__ import annotations

import asyncio
import math
import uuid
from datetime import datetime, timezone, timedelta

# ── Inline data (mirrors stock intelligence mock) ─────────────────────────────

_PHCS = [
    {"id": "phc-vagad",      "name": "PHC Vagad",        "district": "Tapi",    "state": "Gujarat", "phone": "+912626220101", "lat": 21.24, "lng": 73.27},
    {"id": "phc-rajpipla",   "name": "PHC Rajpipla",     "district": "Narmada", "state": "Gujarat", "phone": "+912626220107", "lat": 21.87, "lng": 73.50},
    {"id": "phc-limkheda",   "name": "PHC Limkheda",     "district": "Dahod",   "state": "Gujarat", "phone": "+912626220109", "lat": 22.83, "lng": 74.01},
    {"id": "phc-nizar",      "name": "PHC Nizar",        "district": "Narmada", "state": "Gujarat", "phone": "+912626220103", "lat": 21.91, "lng": 73.61},
    {"id": "phc-songadh",    "name": "PHC Songadh",      "district": "Tapi",    "state": "Gujarat", "phone": "+912626220115", "lat": 21.17, "lng": 73.59},
    {"id": "phc-vyara",      "name": "PHC Vyara",        "district": "Tapi",    "state": "Gujarat", "phone": "+912626220117", "lat": 21.11, "lng": 73.39},
    {"id": "phc-mandvi",     "name": "PHC Mandvi",       "district": "Surat",   "state": "Gujarat", "phone": "+912626220120", "lat": 21.27, "lng": 73.27},
    {"id": "phc-dediapada",  "name": "PHC Dediapada",    "district": "Narmada", "state": "Gujarat", "phone": "+912626220122", "lat": 21.69, "lng": 73.58},
    {"id": "phc-zankhvav",   "name": "PHC Zankhvav",     "district": "Bharuch", "state": "Gujarat", "phone": "+912626220124", "lat": 21.71, "lng": 73.26},
    {"id": "phc-netrang",    "name": "PHC Netrang",      "district": "Bharuch", "state": "Gujarat", "phone": "+912626220126", "lat": 21.61, "lng": 73.44},
    {"id": "phc-garudeshwar","name": "PHC Garudeshwar",  "district": "Narmada", "state": "Gujarat", "phone": "+912626220128", "lat": 21.88, "lng": 73.65},
    {"id": "phc-vansda",     "name": "PHC Vansda",       "district": "Navsari", "state": "Gujarat", "phone": "+912626220130", "lat": 20.77, "lng": 73.49},
]

_MEDICINES = [
    {"name": "ORS Sachets",            "name_gu": "ORS સachets",        "generic": "Oral Rehydration Salts",  "category": "electrolyte",  "unit": "sachets", "dc": 8.0,  "threshold": 150, "essential": True},
    {"name": "Paracetamol 500mg",      "name_gu": "પેરેસીટામૉલ ૫00mg",  "generic": "Paracetamol",             "category": "analgesic",    "unit": "tablets", "dc": 12.0, "threshold": 100, "essential": True},
    {"name": "Iron Folic Acid",        "name_gu": "આઇરન ફૉલિક એcid",   "generic": "Ferrous Sulphate + FA",   "category": "supplement",   "unit": "tablets", "dc": 11.0, "threshold": 200, "essential": True},
    {"name": "Amoxicillin 250mg",      "name_gu": "એmoxicillin ૨50mg",  "generic": "Amoxicillin",             "category": "antibiotic",   "unit": "tablets", "dc": 7.0,  "threshold": 80,  "essential": True},
    {"name": "Metformin 500mg",        "name_gu": "Metformin ૫00mg",    "generic": "Metformin HCl",           "category": "antidiabetic", "unit": "tablets", "dc": 4.5,  "threshold": 60,  "essential": True},
    {"name": "Amlodipine 5mg",         "name_gu": "Amlodipine ૫mg",     "generic": "Amlodipine",              "category": "antihypert.",  "unit": "tablets", "dc": 3.0,  "threshold": 50,  "essential": True},
    {"name": "Artesunate (Malaria)",   "name_gu": "Artesunate (Malaria)","generic": "Artesunate",             "category": "antimalarial", "unit": "vials",   "dc": 2.5,  "threshold": 40,  "essential": True},
    {"name": "Chloroquine 250mg",      "name_gu": "Chloroquine ૨50mg",  "generic": "Chloroquine Phosphate",   "category": "antimalarial", "unit": "tablets", "dc": 2.0,  "threshold": 50,  "essential": True},
    {"name": "Rapid Malaria Test Kits","name_gu": "Malaria Test Kits",  "generic": "Malaria RDT",             "category": "diagnostic",   "unit": "kits",    "dc": 1.8,  "threshold": 25,  "essential": True},
    {"name": "Insulin (Regular)",      "name_gu": "Insulin (Regular)",  "generic": "Human Insulin",           "category": "antidiabetic", "unit": "vials",   "dc": 1.5,  "threshold": 20,  "essential": True},
    {"name": "Anti-TB (DOTS)",         "name_gu": "Anti-TB (DOTS)",     "generic": "DOTS Regimen Kit",        "category": "antibiotic",   "unit": "kits",    "dc": 1.0,  "threshold": 30,  "essential": True},
    {"name": "Aspirin 75mg",           "name_gu": "Aspirin ૭5mg",       "generic": "Acetylsalicylic Acid",    "category": "analgesic",    "unit": "tablets", "dc": 3.0,  "threshold": 50,  "essential": True},
    {"name": "Zinc Tablets",           "name_gu": "Zinc Tablets",       "generic": "Zinc Sulphate",           "category": "supplement",   "unit": "tablets", "dc": 4.0,  "threshold": 80,  "essential": True},
]

# (phc_id, medicine_name, qty, expiry_days_offset)
_INVENTORY = [
    # PHC Vagad
    ("phc-vagad", "ORS Sachets",            18,  180), ("phc-vagad", "Paracetamol 500mg",   420, 365),
    ("phc-vagad", "Iron Folic Acid",         9,   25), ("phc-vagad", "Artesunate (Malaria)",  6,  60),
    ("phc-vagad", "Metformin 500mg",         0,  None), ("phc-vagad", "Amoxicillin 250mg",  110,  90),
    ("phc-vagad", "Aspirin 75mg",            0,  None), ("phc-vagad", "Insulin (Regular)",   4,   20),
    # PHC Rajpipla
    ("phc-rajpipla","ORS Sachets",           5,  120), ("phc-rajpipla","Paracetamol 500mg",  85, 200),
    ("phc-rajpipla","Iron Folic Acid",      280,  270), ("phc-rajpipla","Artesunate (Malaria)",62,300),
    ("phc-rajpipla","Metformin 500mg",      150,  180), ("phc-rajpipla","Amoxicillin 250mg",  40,  45),
    ("phc-rajpipla","Amlodipine 5mg",        22,   15),
    # PHC Limkheda
    ("phc-limkheda","ORS Sachets",          200,  400), ("phc-limkheda","Paracetamol 500mg",  55, 150),
    ("phc-limkheda","Iron Folic Acid",       18,   50), ("phc-limkheda","Metformin 500mg",     0, None),
    ("phc-limkheda","Rapid Malaria Test Kits",3,   30),
    # PHC Nizar
    ("phc-nizar","ORS Sachets",              95,  300), ("phc-nizar","Paracetamol 500mg",    310, 400),
    ("phc-nizar","Insulin (Regular)",         0,  None), ("phc-nizar","Anti-TB (DOTS)",       28, 200),
    # PHC Songadh
    ("phc-songadh","ORS Sachets",            12,   90), ("phc-songadh","Paracetamol 500mg",  180, 300),
    ("phc-songadh","Artesunate (Malaria)",   55,  180), ("phc-songadh","Iron Folic Acid",    350, 330),
    # PHC Vyara
    ("phc-vyara","ORS Sachets",               0,  None), ("phc-vyara","Paracetamol 500mg",   240, 280),
    ("phc-vyara","Metformin 500mg",           35,   60), ("phc-vyara","Chloroquine 250mg",     0, None),
    # PHC Mandvi
    ("phc-mandvi","ORS Sachets",             75,   22), ("phc-mandvi","Iron Folic Acid",     420, 410),
    ("phc-mandvi","Amoxicillin 250mg",        5,    5), ("phc-mandvi","Amlodipine 5mg",      160, 365),
    # PHC Dediapada
    ("phc-dediapada","ORS Sachets",          44,  200), ("phc-dediapada","Artesunate (Malaria)",3, 40),
    ("phc-dediapada","Paracetamol 500mg",   500,  500), ("phc-dediapada","Iron Folic Acid",    0, None),
    # PHC Zankhvav
    ("phc-zankhvav","ORS Sachets",          250,  350), ("phc-zankhvav","Metformin 500mg",   110, 200),
    ("phc-zankhvav","Insulin (Regular)",     35,   90), ("phc-zankhvav","Iron Folic Acid",    14,  28),
    # PHC Netrang
    ("phc-netrang","ORS Sachets",            88,  180), ("phc-netrang","Paracetamol 500mg",  400, 420),
    ("phc-netrang","Rapid Malaria Test Kits",18,   45),
    # PHC Garudeshwar
    ("phc-garudeshwar","ORS Sachets",       130,  300), ("phc-garudeshwar","Artesunate (Malaria)",88,250),
    ("phc-garudeshwar","Metformin 500mg",     0,  None), ("phc-garudeshwar","Anti-TB (DOTS)", 55, 400),
    # PHC Vansda
    ("phc-vansda","ORS Sachets",            320,  380), ("phc-vansda","Iron Folic Acid",     310, 360),
    ("phc-vansda","Insulin (Regular)",        8,   12), ("phc-vansda","Amoxicillin 250mg",   195, 300),
]


def _compute_status(qty: int, threshold: int) -> str:
    if qty == 0:
        return "out_of_stock"
    if qty <= threshold * 0.25:
        return "critical"
    if qty <= threshold:
        return "low"
    return "adequate"


async def seed(db) -> None:
    from sqlalchemy import select
    from app.models import PHC, Medicine, Inventory, InventoryStatus
    now = datetime.now(timezone.utc)

    # ── Upsert PHCs ───────────────────────────────────────────────────────────
    for p in _PHCS:
        existing = (await db.execute(select(PHC).where(PHC.id == p["id"]))).scalar_one_or_none()
        if not existing:
            db.add(PHC(
                id=p["id"], name=p["name"], district=p["district"],
                state=p["state"], phone=p["phone"],
                latitude=p["lat"], longitude=p["lng"],
            ))
    await db.flush()

    # ── Upsert medicines ──────────────────────────────────────────────────────
    for m in _MEDICINES:
        existing = (await db.execute(
            select(Medicine).where(Medicine.name == m["name"])
        )).scalar_one_or_none()
        if not existing:
            db.add(Medicine(
                name=m["name"], name_gu=m["name_gu"], generic_name=m["generic"],
                category=m["category"], unit=m["unit"],
                standard_daily_consumption=m["dc"],
                reorder_threshold_default=m["threshold"],
                is_essential=m["essential"],
            ))
    await db.flush()

    # ── Upsert inventory ──────────────────────────────────────────────────────
    med_map = {m["name"]: m for m in _MEDICINES}
    for phc_id, med_name, qty, expiry_days in _INVENTORY:
        med = med_map.get(med_name, {})
        dc = med.get("dc", 5.0)
        threshold = med.get("threshold", 50)
        days_rem = int(math.floor(qty / dc)) if dc > 0 and qty > 0 else (0 if qty == 0 else None)
        runout_dt = (now + timedelta(days=days_rem)) if days_rem is not None else None
        expiry_dt = (now + timedelta(days=expiry_days)) if expiry_days else None
        status_str = _compute_status(qty, threshold)

        existing = (await db.execute(
            select(Inventory).where(
                Inventory.phc_id == phc_id,
                Inventory.medicine_name == med_name,
            )
        )).scalar_one_or_none()

        if existing:
            existing.quantity = qty
            existing.daily_consumption = dc
            existing.days_remaining = days_rem
            existing.predicted_runout_date = runout_dt
            existing.reorder_threshold = threshold
            existing.status = InventoryStatus(status_str)
            existing.unit = med.get("unit", "tablets")
            existing.expiry_date = expiry_dt
        else:
            db.add(Inventory(
                phc_id=phc_id,
                medicine_name=med_name,
                medicine_name_gu=med.get("name_gu"),
                unit=med.get("unit", "tablets"),
                quantity=qty,
                reorder_threshold=threshold,
                status=InventoryStatus(status_str),
                daily_consumption=dc,
                days_remaining=days_rem,
                predicted_runout_date=runout_dt,
                expiry_date=expiry_dt,
            ))

    await db.commit()
    print(f"[seed_stock] Seeded {len(_PHCS)} PHCs, {len(_MEDICINES)} medicines, {len(_INVENTORY)} inventory records.")


async def main() -> None:
    import os
    os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://jeevasetu:jeevasetu@localhost/jeevasetu")
    os.environ.setdefault("SECRET_KEY", "seed-only-not-for-production")
    from app.core.database import AsyncSessionLocal, engine, Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await seed(db)


if __name__ == "__main__":
    asyncio.run(main())
