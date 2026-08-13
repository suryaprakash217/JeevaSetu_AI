"""
WebSocket endpoint for real-time triage updates.
Broadcasts new triage events to connected command-center clients.
"""
from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import structlog

logger = structlog.get_logger(__name__)
router = APIRouter()

# In-memory connection registry (replace with Redis pub/sub for multi-instance)
_connections: set[WebSocket] = set()


@router.websocket("/triage-feed")
async def triage_feed(websocket: WebSocket):
    """
    Real-time triage event feed for the command center.
    Sends JSON messages when new triage sessions are created.
    """
    await websocket.accept()
    _connections.add(websocket)
    logger.info("ws.connected", total=len(_connections))

    try:
        while True:
            # Keep alive — client sends ping every 30s
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        _connections.discard(websocket)
        logger.info("ws.disconnected", total=len(_connections))


async def broadcast_triage(event: dict) -> None:
    """Broadcast a triage event to all connected command-center clients."""
    if not _connections:
        return
    message = json.dumps({"type": "triage_update", "payload": event})
    dead: set[WebSocket] = set()
    for ws in _connections:
        try:
            await ws.send_text(message)
        except Exception:
            dead.add(ws)
    _connections.difference_update(dead)
