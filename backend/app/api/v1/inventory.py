"""
Inventory management endpoints.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models import User, Inventory, InventoryStatus
from app.schemas import InventoryUpdate, InventoryOut
from app.api.dependencies import get_current_user, require_roles

router = APIRouter()


def _compute_status(qty: int, threshold: int) -> InventoryStatus:
    if qty == 0:
        return InventoryStatus.OUT_OF_STOCK
    if qty <= threshold * 0.25:
        return InventoryStatus.CRITICAL
    if qty <= threshold:
        return InventoryStatus.LOW
    return InventoryStatus.ADEQUATE


@router.get("/", response_model=list[InventoryOut])
async def list_inventory(
    phc_id: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(Inventory).order_by(Inventory.status, Inventory.medicine_name)
    if phc_id:
        q = q.where(Inventory.phc_id == phc_id)
    rows = (await db.execute(q)).scalars().all()
    return [InventoryOut.model_validate(r) for r in rows]


@router.patch("/", response_model=InventoryOut)
async def update_inventory(
    body: InventoryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("asha_worker", "phc_staff", "administrator")),
):
    result = await db.execute(
        select(Inventory).where(
            Inventory.phc_id == body.phc_id,
            Inventory.medicine_name == body.medicine_name,
        )
    )
    item = result.scalar_one_or_none()
    threshold = body.reorder_threshold or (item.reorder_threshold if item else 50)

    if item:
        item.quantity = body.quantity
        item.reorder_threshold = threshold
        item.status = _compute_status(body.quantity, threshold)
        item.updated_by_id = current_user.id
        if body.expiry_date:
            item.expiry_date = body.expiry_date
    else:
        item = Inventory(
            phc_id=body.phc_id,
            medicine_name=body.medicine_name,
            quantity=body.quantity,
            reorder_threshold=threshold,
            status=_compute_status(body.quantity, threshold),
            updated_by_id=current_user.id,
            expiry_date=body.expiry_date,
        )
        db.add(item)

    await db.flush()
    return InventoryOut.model_validate(item)
