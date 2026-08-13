from fastapi import APIRouter

from app.api.v1 import (
    auth, triage, patients, inventory, voice, command, users, orchestrate, stock,
    triage_workflow, teleconsultations, followups,
)

api_router = APIRouter()

api_router.include_router(auth.router,             prefix="/auth",             tags=["auth"])
api_router.include_router(users.router,            prefix="/users",            tags=["users"])
api_router.include_router(triage.router,           prefix="/triage",           tags=["triage (legacy)"])
api_router.include_router(triage_workflow.router,  prefix="/triage-workflow",  tags=["triage workflow"])
api_router.include_router(patients.router,         prefix="/patients",         tags=["patients"])
api_router.include_router(inventory.router,        prefix="/inventory",        tags=["inventory"])
api_router.include_router(stock.router,            prefix="/stock",            tags=["stock"])
api_router.include_router(voice.router,            prefix="/voice",            tags=["voice"])
api_router.include_router(command.router,          prefix="/command",          tags=["command"])
api_router.include_router(orchestrate.router,      prefix="/orchestrate",      tags=["orchestrator"])
api_router.include_router(teleconsultations.router, prefix="/teleconsultations", tags=["teleconsultations"])
api_router.include_router(followups.router,        prefix="/followups",        tags=["followups"])
