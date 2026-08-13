"""
AI provider abstraction layer.

All AI providers implement the AIProvider protocol.
IBM Granite (via watsonx.ai) is the primary provider.
Additional providers can be added without changing agent code.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


# ── Data contracts ────────────────────────────────────────────────────────────

@dataclass
class AIMessage:
    role: str                  # "system" | "user" | "assistant"
    content: str


@dataclass
class AIResponse:
    content: str
    provider: str              # which provider generated this
    model: str
    usage: dict[str, int] = field(default_factory=dict)
    raw: Any = None            # provider-specific raw response


@dataclass
class ToolDefinition:
    name: str
    description: str
    parameters: dict[str, Any]  # JSON Schema object


@dataclass
class ToolCall:
    tool_name: str
    arguments: dict[str, Any]
    call_id: str = ""


@dataclass
class AgentStep:
    step: int
    thought: str
    action: str
    action_input: dict[str, Any]
    observation: str
    timestamp_ms: int = 0


# ── Provider protocol ─────────────────────────────────────────────────────────

class AIProvider(ABC):
    """
    Abstract base class for all AI providers.
    Implement this interface to add a new LLM provider.
    """

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Human-readable name, e.g. 'ibm_granite'."""

    @property
    @abstractmethod
    def model_id(self) -> str:
        """Model identifier string."""

    @abstractmethod
    async def complete(
        self,
        messages: list[AIMessage],
        temperature: float = 0.3,
        max_tokens: int = 1024,
    ) -> AIResponse:
        """Generate a completion from a list of messages."""

    @abstractmethod
    async def complete_json(
        self,
        messages: list[AIMessage],
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> dict[str, Any]:
        """Generate a JSON-structured completion. Must return a parsed dict."""

    @abstractmethod
    async def is_available(self) -> bool:
        """Return True if the provider is configured and reachable."""
