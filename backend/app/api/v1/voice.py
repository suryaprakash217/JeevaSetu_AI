"""
Voice / Speech-to-Text endpoints.

The STT abstraction layer allows swapping providers via STT_PROVIDER env var.
Supported: browser (passthrough), ibm_watson, google, azure.
"""
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from app.models import User
from app.api.dependencies import get_current_user
from app.voice.stt import get_stt_provider
from app.schemas import TranscribeResponse

router = APIRouter()


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(
    audio: UploadFile = File(...),
    language: str = Form("gu-IN"),
    current_user: User = Depends(get_current_user),
):
    """
    Transcribe uploaded audio using the configured STT provider.
    Supports Gujarati (gu-IN), Hindi (hi-IN), English (en-IN).
    """
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty audio file")

    provider = get_stt_provider()
    result = await provider.transcribe(data, language_code=language)
    return TranscribeResponse(**result)


@router.get("/providers")
async def list_stt_providers(_: User = Depends(get_current_user)):
    """Return available STT providers and the currently active one."""
    from app.core.config import settings
    return {
        "active": settings.STT_PROVIDER,
        "available": ["browser", "ibm_watson", "google", "azure"],
        "supported_languages": [
            {"code": "gu-IN", "name": "Gujarati", "dialects": ["Bhili", "Gamit", "Dubla"]},
            {"code": "hi-IN", "name": "Hindi"},
            {"code": "en-IN", "name": "English (Indian)"},
        ],
    }
