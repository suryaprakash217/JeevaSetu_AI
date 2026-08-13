from fastapi import APIRouter
from fastapi.routing import APIRouter as _APIRouter

from app.api.websocket import triage_ws

ws_router = APIRouter()
ws_router.include_router(triage_ws.router)
