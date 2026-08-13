"""
Provider registry — returns the configured AI provider.
Falls back gracefully when IBM credentials are absent (development mode).
"""
from __future__ import annotations

import structlog

from app.ai.base import AIProvider
from app.core.config import settings

logger = structlog.get_logger(__name__)

_provider_instance: AIProvider | None = None


def get_ai_provider() -> AIProvider:
    """
    FastAPI dependency: returns the active AI provider.

    Priority:
      1. IBM Granite (if IBM_WATSONX_* env vars are set)
      2. FallbackProvider (rule-based only, no LLM calls) for local dev

    Add additional providers here (OpenAI, Azure, etc.) by importing
    and checking their respective config flags.
    """
    global _provider_instance

    if _provider_instance is not None:
        return _provider_instance

    if settings.is_ibm_configured:
        logger.info("ai.provider.selected", provider="ibm_granite", model=settings.IBM_GRANITE_MODEL_ID)
        from app.ai.providers.ibm_granite import GraniteProvider
        _provider_instance = GraniteProvider()
    else:
        logger.warning(
            "ai.provider.fallback",
            reason="IBM credentials not configured",
            hint="Set IBM_WATSONX_API_KEY, IBM_WATSONX_URL, IBM_WATSONX_PROJECT_ID in .env",
        )
        from app.ai.providers.fallback import FallbackProvider
        _provider_instance = FallbackProvider()

    return _provider_instance
