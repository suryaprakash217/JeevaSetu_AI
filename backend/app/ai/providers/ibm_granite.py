"""
IBM watsonx.ai / Granite provider.

Credentials are loaded exclusively from environment variables:
  IBM_WATSONX_API_KEY
  IBM_WATSONX_URL
  IBM_WATSONX_PROJECT_ID
  IBM_GRANITE_MODEL_ID

Never hard-code credentials here.
"""
from __future__ import annotations

import json
import re
from typing import Any

import structlog

from app.ai.base import AIProvider, AIMessage, AIResponse
from app.core.config import settings

logger = structlog.get_logger(__name__)


class GraniteProvider(AIProvider):
    """
    IBM Granite via watsonx.ai SDK.
    Lazy-initialises the client so the app starts even without IBM credentials
    (for development / offline use). A NotConfiguredError is raised only
    when generate() is actually called.
    """

    def __init__(self) -> None:
        self._client = None

    def _get_client(self):
        if self._client is not None:
            return self._client

        if not settings.is_ibm_configured:
            raise RuntimeError(
                "IBM watsonx.ai is not configured. "
                "Set IBM_WATSONX_API_KEY, IBM_WATSONX_URL, and IBM_WATSONX_PROJECT_ID "
                "in your .env file."
            )

        # Import lazily so the app can start without the package installed
        try:
            from ibm_watsonx_ai import Credentials
            from ibm_watsonx_ai.foundation_models import ModelInference
        except ImportError as exc:
            raise RuntimeError(
                "ibm-watsonx-ai package is not installed. Run: pip install ibm-watsonx-ai"
            ) from exc

        credentials = Credentials(
            url=settings.IBM_WATSONX_URL,
            api_key=settings.IBM_WATSONX_API_KEY,
        )
        self._client = ModelInference(
            model_id=settings.IBM_GRANITE_MODEL_ID,
            credentials=credentials,
            project_id=settings.IBM_WATSONX_PROJECT_ID,
            params={
                "max_new_tokens": settings.IBM_GRANITE_MAX_TOKENS,
                "temperature": settings.IBM_GRANITE_TEMPERATURE,
            },
        )
        return self._client

    @property
    def provider_name(self) -> str:
        return "ibm_granite"

    @property
    def model_id(self) -> str:
        return settings.IBM_GRANITE_MODEL_ID

    async def complete(
        self,
        messages: list[AIMessage],
        temperature: float = 0.3,
        max_tokens: int = 1024,
    ) -> AIResponse:
        client = self._get_client()
        prompt = self._messages_to_prompt(messages)

        logger.debug("granite.generate", prompt_len=len(prompt))

        # watsonx.ai SDK is synchronous; run in threadpool
        import asyncio
        loop = asyncio.get_event_loop()
        raw = await loop.run_in_executor(
            None,
            lambda: client.generate_text(
                prompt=prompt,
                params={"max_new_tokens": max_tokens, "temperature": temperature},
            ),
        )

        return AIResponse(
            content=raw,
            provider=self.provider_name,
            model=self.model_id,
            raw=raw,
        )

    async def complete_json(
        self,
        messages: list[AIMessage],
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> dict[str, Any]:
        # Append JSON instruction to last user message
        json_messages = list(messages)
        if json_messages and json_messages[-1].role == "user":
            json_messages[-1] = AIMessage(
                role="user",
                content=json_messages[-1].content
                + "\n\nRespond ONLY with valid JSON. No markdown fences, no extra text.",
            )

        response = await self.complete(json_messages, temperature=temperature, max_tokens=max_tokens)
        return self._parse_json(response.content)

    async def is_available(self) -> bool:
        try:
            self._get_client()
            return True
        except Exception:
            return False

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _messages_to_prompt(self, messages: list[AIMessage]) -> str:
        """
        Convert message list to Granite instruct format.
        Granite uses <|system|>, <|user|>, <|assistant|> tokens.
        """
        parts: list[str] = []
        for msg in messages:
            if msg.role == "system":
                parts.append(f"<|system|>\n{msg.content}")
            elif msg.role == "user":
                parts.append(f"<|user|>\n{msg.content}")
            elif msg.role == "assistant":
                parts.append(f"<|assistant|>\n{msg.content}")
        parts.append("<|assistant|>")
        return "\n".join(parts)

    def _parse_json(self, text: str) -> dict[str, Any]:
        # Strip markdown fences
        cleaned = re.sub(r"^```(?:json)?\n?", "", text.strip(), flags=re.IGNORECASE)
        cleaned = re.sub(r"\n?```$", "", cleaned.strip())
        return json.loads(cleaned)
