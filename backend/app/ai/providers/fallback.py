"""
Fallback AI provider — used in local development when IBM credentials
are not configured. Returns clearly labelled stub responses so the
application remains usable without cloud credentials.

THIS PROVIDER MUST NOT BE USED IN PRODUCTION.
"""
from __future__ import annotations

import json
from typing import Any

import structlog

from app.ai.base import AIProvider, AIMessage, AIResponse

logger = structlog.get_logger(__name__)

_STUB_NOTICE = (
    "[DEVELOPMENT MODE — IBM Granite not configured] "
    "This is a stub response for local development only. "
    "Configure IBM_WATSONX_API_KEY, IBM_WATSONX_URL, IBM_WATSONX_PROJECT_ID "
    "in your .env file to enable real AI responses."
)


class FallbackProvider(AIProvider):
    """
    Development-only stub provider.
    Returns labelled placeholder responses so the API stays runnable
    without cloud credentials during local development.
    """

    @property
    def provider_name(self) -> str:
        return "fallback_dev"

    @property
    def model_id(self) -> str:
        return "none"

    async def complete(
        self,
        messages: list[AIMessage],
        temperature: float = 0.3,
        max_tokens: int = 1024,
    ) -> AIResponse:
        logger.warning("fallback.provider.used", notice=_STUB_NOTICE)
        return AIResponse(
            content=_STUB_NOTICE,
            provider=self.provider_name,
            model=self.model_id,
        )

    async def complete_json(
        self,
        messages: list[AIMessage],
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> dict[str, Any]:
        logger.warning("fallback.provider.used", notice=_STUB_NOTICE)
        return {
            "_dev_notice": _STUB_NOTICE,
            "severity": "yellow",
            "rationale": "Development mode — IBM Granite not configured.",
            "recommendations": ["Configure IBM credentials to enable AI triage."],
            "escalation_required": False,
            "confidence": 0.0,
        }

    async def is_available(self) -> bool:
        return False
