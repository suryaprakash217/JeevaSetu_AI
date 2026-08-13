"""
User management endpoints (admin only for most operations).
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import hash_password
from app.models import User, UserRole
from app.schemas import UserCreate, UserOut
from app.api.dependencies import get_current_user, require_roles

router = APIRouter()


@router.post("/register", response_model=UserOut, status_code=201)
async def register_user(body: UserCreate, db: AsyncSession = Depends(get_db)):
    """Public registration — creates PATIENT accounts only."""
    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Public registration only allows patient role
    role = UserRole.PATIENT
    user = User(
        email=body.email,
        hashed_password=hash_password(body.password),
        full_name=body.full_name,
        phone=body.phone,
        role=role,
        language_pref=body.language_pref,
    )
    db.add(user)
    await db.flush()
    return UserOut.model_validate(user)


@router.post("/admin/create", response_model=UserOut, status_code=201)
async def admin_create_user(
    body: UserCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_roles("administrator")),
):
    """Administrator-only: create any role user."""
    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    try:
        role = UserRole(body.role)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid role: {body.role}")

    user = User(
        email=body.email,
        hashed_password=hash_password(body.password),
        full_name=body.full_name,
        phone=body.phone,
        role=role,
        language_pref=body.language_pref,
    )
    db.add(user)
    await db.flush()
    return UserOut.model_validate(user)


@router.get("/me", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)
