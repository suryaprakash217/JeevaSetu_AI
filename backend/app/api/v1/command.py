"""
Command center / dashboard endpoints.
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import User, TriageSession, Inventory, InventoryStatus, PHCStaffProfile
from app.schemas import DashboardStats
from app.api.dependencies import require_roles

router = APIRouter()


@router.get("/stats", response_model=DashboardStats)
async def dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_roles("phc_staff", "administrator")),
):
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    total_today = (await db.execute(
        select(func.count(TriageSession.id)).where(TriageSession.created_at >= today)
    )).scalar_one()

    rows = (await db.execute(
        select(TriageSession.severity, func.count(TriageSession.id))
        .where(TriageSession.created_at >= today)
        .group_by(TriageSession.severity)
    )).all()
    breakdown = {r[0]: r[1] for r in rows}

    stock_alerts = (await db.execute(
        select(func.count(Inventory.id)).where(
            Inventory.status.in_([InventoryStatus.LOW, InventoryStatus.CRITICAL, InventoryStatus.OUT_OF_STOCK])
        )
    )).scalar_one()

    available_doctors = (await db.execute(
        select(func.count(PHCStaffProfile.id)).where(PHCStaffProfile.is_available == True)
    )).scalar_one()

    return DashboardStats(
        total_today=total_today,
        severity_breakdown={"green": breakdown.get("green", 0), "yellow": breakdown.get("yellow", 0), "red": breakdown.get("red", 0)},
        stock_alerts=stock_alerts,
        pending_followups=0,   # populated by followup service
        available_doctors=available_doctors,
    )


@router.get("/recent-triages")
async def recent_triages(
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_roles("phc_staff", "administrator")),
):
    rows = (await db.execute(
        select(TriageSession).order_by(TriageSession.created_at.desc()).limit(min(limit, 100))
    )).scalars().all()
    return [
        {
            "id": r.id, "severity": r.severity, "symptoms_raw": r.symptoms_raw[:80],
            "escalation_required": r.escalation_required, "created_at": r.created_at,
            "ai_provider": r.ai_provider,
        }
        for r in rows
    ]
