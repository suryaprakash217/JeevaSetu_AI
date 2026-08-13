"""
Voice / STT provider abstraction layer.

The active provider is selected by STT_PROVIDER env var:
  browser      — no server-side STT; client sends pre-transcribed text
  ibm_watson   — IBM Watson Speech to Text
  google       — Google Cloud Speech-to-Text v2
  azure        — Azure Cognitive Services STT

Adding a new provider:
  1. Create a class in this module implementing STTProvider
  2. Add an elif branch in get_stt_provider()
  That's all — no other code changes needed.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

import structlog

from app.core.config import settings

logger = structlog.get_logger(__name__)


# ── Protocol ──────────────────────────────────────────────────────────────────

class STTProvider(ABC):
    @property
    @abstractmethod
    def provider_name(self) -> str: ...

    @abstractmethod
    async def transcribe(
        self, audio_bytes: bytes, language_code: str = "gu-IN"
    ) -> dict[str, Any]: ...


# ── Passthrough (browser handles STT) ────────────────────────────────────────

class BrowserSTTProvider(STTProvider):
    """
    No server-side transcription — the browser's Web Speech API handles STT.
    This endpoint is a no-op passthrough that returns an empty transcript.
    The actual transcript is sent directly by the frontend.
    """

    @property
    def provider_name(self) -> str:
        return "browser"

    async def transcribe(self, audio_bytes: bytes, language_code: str = "gu-IN") -> dict[str, Any]:
        return {"transcript": "", "confidence": 0.0, "language_detected": language_code, "provider": self.provider_name}


# ── IBM Watson STT ────────────────────────────────────────────────────────────

class IBMWatsonSTTProvider(STTProvider):
    """IBM Watson Speech to Text with Gujarati model support."""

    @property
    def provider_name(self) -> str:
        return "ibm_watson"

    async def transcribe(self, audio_bytes: bytes, language_code: str = "gu-IN") -> dict[str, Any]:
        if not settings.IBM_WATSON_STT_API_KEY or not settings.IBM_WATSON_STT_URL:
            raise RuntimeError("IBM Watson STT credentials not configured. Set IBM_WATSON_STT_API_KEY and IBM_WATSON_STT_URL.")

        try:
            from ibm_watson import SpeechToTextV1
            from ibm_cloud_sdk_core.authenticators import IAMAuthenticator
        except ImportError:
            raise RuntimeError("ibm-watson package not installed. Run: pip install ibm-watson")

        authenticator = IAMAuthenticator(settings.IBM_WATSON_STT_API_KEY)
        stt = SpeechToTextV1(authenticator=authenticator)
        stt.set_service_url(settings.IBM_WATSON_STT_URL)

        import asyncio
        loop = asyncio.get_event_loop()

        # Map language code to Watson model
        model_map = {
            "gu-IN": "en-IN_Telephony",   # Use en-IN as closest available; gu-IN support TBD
            "hi-IN": "hi-IN_Telephony",
            "en-IN": "en-IN_Telephony",
        }
        model = model_map.get(language_code, "en-IN_Telephony")

        result = await loop.run_in_executor(
            None,
            lambda: stt.recognize(
                audio=audio_bytes,
                content_type="audio/webm",
                model=model,
            ).get_result(),
        )

        transcript = result.get("results", [{}])[0].get("alternatives", [{}])[0].get("transcript", "")
        confidence = result.get("results", [{}])[0].get("alternatives", [{}])[0].get("confidence", 0.0)

        return {
            "transcript": transcript.strip(),
            "confidence": confidence,
            "language_detected": language_code,
            "provider": self.provider_name,
        }


# ── Google Cloud STT ──────────────────────────────────────────────────────────

class GoogleSTTProvider(STTProvider):
    """Google Cloud Speech-to-Text v2 with Gujarati (gu-IN) support."""

    @property
    def provider_name(self) -> str:
        return "google"

    async def transcribe(self, audio_bytes: bytes, language_code: str = "gu-IN") -> dict[str, Any]:
        import json, asyncio
        if not settings.GOOGLE_CLOUD_STT_CREDENTIALS_JSON:
            raise RuntimeError("GOOGLE_CLOUD_STT_CREDENTIALS_JSON not configured.")

        try:
            from google.cloud import speech
            from google.oauth2.service_account import Credentials
        except ImportError:
            raise RuntimeError("google-cloud-speech not installed.")

        creds = Credentials.from_service_account_info(json.loads(settings.GOOGLE_CLOUD_STT_CREDENTIALS_JSON))
        client = speech.SpeechClient(credentials=creds)

        audio = speech.RecognitionAudio(content=audio_bytes)
        config = speech.RecognitionConfig(
            encoding=speech.RecognitionConfig.AudioEncoding.WEBM_OPUS,
            sample_rate_hertz=48000,
            language_code=language_code,
            alternative_language_codes=["hi-IN", "en-IN"],
            enable_automatic_punctuation=True,
        )

        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(None, lambda: client.recognize(config=config, audio=audio))
        result = response.results[0] if response.results else None
        alt = result.alternatives[0] if (result and result.alternatives) else None

        return {
            "transcript": (alt.transcript if alt else "").strip(),
            "confidence": alt.confidence if alt else 0.0,
            "language_detected": language_code,
            "provider": self.provider_name,
        }


# ── Azure STT ─────────────────────────────────────────────────────────────────

class AzureSTTProvider(STTProvider):
    """Azure Cognitive Services Speech-to-Text."""

    @property
    def provider_name(self) -> str:
        return "azure"

    async def transcribe(self, audio_bytes: bytes, language_code: str = "gu-IN") -> dict[str, Any]:
        if not settings.AZURE_STT_KEY or not settings.AZURE_STT_REGION:
            raise RuntimeError("AZURE_STT_KEY and AZURE_STT_REGION not configured.")
        # Azure SDK integration: implement with azure-cognitiveservices-speech
        raise NotImplementedError("Azure STT integration not yet implemented. See app/voice/stt.py.")


# ── Dialect normalizer ────────────────────────────────────────────────────────

_DIALECT_VOCAB = [
    ("તાપડો", "તાવ", "fever"),        # Bhili
    ("ઉલ્ટી", "ઊલ્ટી", "vomiting"),
    ("ઝાડા", "ઝાડો", "diarrhea"),
    ("ડોકુ દુખે", "માથું દુઃખે", "headache"),
]


def normalize_dialect(text: str) -> str:
    """Post-process STT output to normalize tribal dialect variants."""
    for source, target, _ in _DIALECT_VOCAB:
        text = text.replace(source, target)
    return text


# ── Registry ──────────────────────────────────────────────────────────────────

_stt_instance: STTProvider | None = None


def get_stt_provider() -> STTProvider:
    """FastAPI dependency / singleton factory for the active STT provider."""
    global _stt_instance
    if _stt_instance is not None:
        return _stt_instance

    provider_name = settings.STT_PROVIDER.lower()

    if provider_name == "ibm_watson":
        _stt_instance = IBMWatsonSTTProvider()
    elif provider_name == "google":
        _stt_instance = GoogleSTTProvider()
    elif provider_name == "azure":
        _stt_instance = AzureSTTProvider()
    else:
        _stt_instance = BrowserSTTProvider()

    logger.info("stt.provider.selected", provider=_stt_instance.provider_name)
    return _stt_instance
