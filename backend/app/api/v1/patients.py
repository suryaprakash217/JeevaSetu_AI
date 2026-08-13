"""
Patient management endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models import User, Patient
from app.schemas import PatientCreate, PatientOut
from app.api.dependencies import get_current_user, require_roles

router = APIRouter()


@router.post("/", response_model=PatientOut, status_code=201)
async def register_patient(
    body: PatientCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("asha_worker", "phc_staff", "administrator")),
):
    patient = Patient(
        name=body.name,
        name_gu=body.name_gu,
        dob=body.dob,
        gender=body.gender,
        phone=body.phone,
        village=body.village,
        district=body.district,
        language_pref=body.language_pref,
        chronic_conditions=body.chronic_conditions,
    )
    db.add(patient)
    await db.flush()
    return PatientOut.model_validate(patient)


@router.get("/", response_model=list[PatientOut])
async def list_patients(
    search: str = Query("", max_length=100),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("asha_worker", "phc_staff", "administrator")),
):
    q = select(Patient).where(Patient.is_active == True).order_by(Patient.created_at.desc()).limit(limit)
    if search:
        q = q.where(Patient.name.ilike(f"%{search}%"))
    rows = (await db.execute(q)).scalars().all()
    return [PatientOut.model_validate(r) for r in rows]


@router.get("/{patient_id}", response_model=PatientOut)
async def get_patient(
    patient_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Patient).where(Patient.id == patient_id))
    patient = result.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return PatientOut.model_validate(patient)
