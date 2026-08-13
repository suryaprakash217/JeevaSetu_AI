"""
Medicine Stock Management API
==============================
Endpoints:

  POST /api/v1/stock/query/runout          — PHCs at risk of running out
  GET  /api/v1/stock/query/critically-low  — All critically low medicines
  GET  /api/v1/stock/query/expiry          — Medicines expiring soon
  GET  /api/v1/stock/query/transfers       — Transfer recommendations
  GET  /api/v1/stock/phc-map              — PHC-level geographic map data
  GET  /api/v1/stock/alerts               — Active stock alerts
  POST /api/v1/stock/alerts/{id}/acknowledge — Acknowledge an alert
  POST /api/v1/stock/transactions         — Record a stock movement

All queries return structured data + an AI narrative summary where available.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query, Path, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from app.core.database import get_db
from app.models import (
    User, Inventory, InventoryStatus,
    StockTransaction, TransactionType,
    StockAlert, AlertType, AlertSeverity,
)
from app.schemas import (
    StockTransactionCreate, StockTransactionOut,
    StockAlertOut,
    RunoutQueryResult, CriticallyLowResult,
    ExpiryQueryResult, TransferQueryResult, PHCMapResult,
)
from app.api.dependencies import get_current_user, require_roles
from app.ai.registry import get_ai_provider
from app.ai.base import AIProvider
from app.agents.medicine_stock_agent import MedicineStockAgent

router = APIRouter()

_NOW = lambda: datetime.now(timezone.utc)


# ── Request bodies ─────────────────────────────────────────────────────────────

class RunoutQueryRequest(BaseModel):
    medicine_name: str = Field(min_length=2, max_length=100,
                               description="Medicine name (substring match)", example="ORS")
    within_days: int = Field(default=7, ge=1, le=90,
                             description="Runout prediction window in days")


# ── Intelligence query endpoints ──────────────────────────────────────────────

@router.post("/query/runout", summary="Which PHCs may run out of a medicine within N days?")
async def runout_query(
    body: RunoutQueryRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Predicts which PHCs are at risk of running out of a medicine.
    Calculates `days_remaining = quantity / daily_consumption` for every PHC.

    Example: `{"medicine_name": "ORS Sachets", "within_days": 7}`
    """
    agent = MedicineStockAgent(ai_provider)
    result = await agent.run_runout_query(
        medicine_name=body.medicine_name,
        within_days=body.within_days,
        db=db,
    )
    return result


@router.get("/query/critically-low", summary="Which medicines are critically low right now?")
async def critically_low_query(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Returns all medicines with status = critical or out_of_stock across all PHCs,
    sorted by urgency (out_of_stock first, then days_remaining ascending).
    """
    agent = MedicineStockAgent(ai_provider)
    result = await agent.run_critically_low_query(db=db)
    return result


@router.get("/query/expiry", summary="Which medicines are expiring soon?")
async def expiry_query(
    within_days: int = Query(default=90, ge=1, le=365,
                             description="Show medicines expiring within this many days"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Returns all medicines expiring within `within_days` days.
    Urgency classification:
      - expired   : expiry_date < today
      - critical  : ≤ 30 days remaining
      - warning   : ≤ 90 days remaining (or custom within_days)
    """
    agent = MedicineStockAgent(ai_provider)
    result = await agent.run_expiry_query(within_days=within_days, db=db)
    return result


@router.get("/query/transfers", summary="Where should stock be transferred?")
async def transfer_query(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    ai_provider: AIProvider = Depends(get_ai_provider),
):
    """
    Identifies PHC pairs where transferring surplus stock would resolve shortages.
    Algorithm: matches adequate-surplus PHCs to critical/out-of-stock PHCs for the same medicine.
    Returns recommended transfer quantity (40% of donor surplus above threshold).
    """
    agent = MedicineStockAgent(ai_provider)
    result = await agent.run_transfer_query(db=db)
    return result


@router.get("/phc-map", summary="PHC-level medicine availability map data")
async def phc_map(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns per-PHC stock status for the geographic availability map.
    Each PHC is assigned an overall_status (green / yellow / orange / red)
    based on the proportion of medicines in shortage.
    """
    agent = MedicineStockAgent(ai_provider=None)
    result = await agent.run_phc_map_query(db=db)
    return result


# ── Stock alerts ──────────────────────────────────────────────────────────────

@router.get("/alerts", summary="List active stock alerts")
async def list_alerts(
    phc_id: Optional[str] = Query(None, description="Filter by PHC"),
    alert_type: Optional[str] = Query(None, description="Filter by alert type"),
    severity: Optional[str] = Query(None, description="Filter by severity: info | warning | critical"),
    active_only: bool = Query(True, description="Only return unacknowledged alerts"),
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List stock alerts. Filterable by PHC, type, severity, and active status."""
    q = select(StockAlert).order_by(StockAlert.created_at.desc()).limit(limit)
    if phc_id:
        q = q.where(StockAlert.phc_id == phc_id)
    if alert_type:
        q = q.where(StockAlert.alert_type == alert_type)
    if severity:
        q = q.where(StockAlert.severity == severity)
    if active_only:
        q = q.where(StockAlert.is_active == True)  # noqa: E712

    rows = (await db.execute(q)).scalars().all()
    return {
        "count": len(rows),
        "alerts": [StockAlertOut.model_validate(r) for r in rows],
    }


@router.post("/alerts/{alert_id}/acknowledge",
             summary="Acknowledge a stock alert")
async def acknowledge_alert(
    alert_id: str = Path(..., description="Alert ID"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_roles("asha_worker", "phc_staff", "administrator")
    ),
):
    """Mark a stock alert as acknowledged. Requires PHC staff or admin role."""
    result = await db.execute(
        select(StockAlert).where(StockAlert.id == alert_id)
    )
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    if not alert.is_active:
        raise HTTPException(status_code=409, detail="Alert is already acknowledged.")

    alert.is_active = False
    alert.acknowledged_by_id = current_user.id
    alert.acknowledged_at = _NOW()
    await db.flush()
    return {"acknowledged": True, "alert_id": alert_id}


# ── Stock transactions ────────────────────────────────────────────────────────

@router.post("/transactions",
             response_model=StockTransactionOut,
             summary="Record a stock movement")
async def record_transaction(
    body: StockTransactionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_roles("asha_worker", "phc_staff", "administrator")
    ),
):
    """
    Record a stock movement (receipt, dispensed, adjustment, transfer).
    Automatically updates the inventory quantity, status, days_remaining,
    and predicted_runout_date.
    """
    # Validate transaction type
    try:
        tx_type = TransactionType(body.transaction_type)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid transaction_type. Must be one of: {[t.value for t in TransactionType]}",
        )

    # Load inventory record
    inv_result = await db.execute(
        select(Inventory).where(
            and_(
                Inventory.phc_id == body.phc_id,
                Inventory.medicine_name == body.medicine_name,
            )
        )
    )
    inv = inv_result.scalar_one_or_none()
    if not inv:
        raise HTTPException(
            status_code=404,
            detail=f"No inventory record for {body.medicine_name} at PHC {body.phc_id}. "
                   "Create it first via PATCH /api/v1/inventory/.",
        )

    # Apply delta
    new_qty = max(0, inv.quantity + body.quantity_delta)
    inv.quantity = new_qty

    # Recompute analytics
    dc = inv.daily_consumption or 5.0
    days = int(new_qty / dc) if dc > 0 and new_qty > 0 else (0 if new_qty == 0 else None)
    inv.days_remaining = days
    if days is not None and days >= 0:
        from datetime import timedelta
        inv.predicted_runout_date = _NOW() + timedelta(days=days)
    else:
        inv.predicted_runout_date = None

    # Recompute status
    t = inv.reorder_threshold or 50
    if new_qty == 0:
        inv.status = InventoryStatus.OUT_OF_STOCK
    elif new_qty <= t * 0.25:
        inv.status = InventoryStatus.CRITICAL
    elif new_qty <= t:
        inv.status = InventoryStatus.LOW
    else:
        inv.status = InventoryStatus.ADEQUATE

    # Create transaction record
    tx = StockTransaction(
        inventory_id=inv.id,
        phc_id=body.phc_id,
        medicine_name=body.medicine_name,
        transaction_type=tx_type,
        quantity_delta=body.quantity_delta,
        quantity_after=new_qty,
        reference_id=body.reference_id,
        notes=body.notes,
        recorded_by_id=current_user.id,
    )
    db.add(tx)

    # Auto-generate alert if now critical or out_of_stock
    if inv.status in (InventoryStatus.CRITICAL, InventoryStatus.OUT_OF_STOCK):
        alert_type = (AlertType.OUT_OF_STOCK
                      if inv.status == InventoryStatus.OUT_OF_STOCK
                      else AlertType.LOW_STOCK)
        alert_sev = AlertSeverity.CRITICAL
        alert = StockAlert(
            inventory_id=inv.id,
            phc_id=body.phc_id,
            medicine_name=body.medicine_name,
            alert_type=alert_type,
            severity=alert_sev,
            message=(
                f"{body.medicine_name} at PHC {body.phc_id} is {inv.status.value}. "
                f"Remaining: {new_qty} {inv.unit}. Days remaining: {days or 0}."
            ),
            days_until_event=days,
            suggested_action="Contact district store for urgent replenishment.",
        )
        db.add(alert)

    await db.flush()
    return StockTransactionOut.model_validate(tx)
