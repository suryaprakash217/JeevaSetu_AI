"""
JeevaSetu AI — Agent Orchestration Layer

Seven purpose-built agents, each with a clear responsibility,
input/output schema, tool set, and safety constraints.

Agents are coordinated by the Orchestrator which uses a deterministic
state machine — agents never call each other directly.

Agent list:
  1. VoiceTriageAgent       — symptom extraction from voice/text input
  2. SeverityAgent          — 4-level risk classification
  3. TeleconsultAgent       — consultation scheduling and matching
  4. StockAgent             — medicine availability checking
  5. FollowupAgent          — chronic patient reminder generation
  6. AshaAssistantAgent     — ASHA worker advisory support
  7. EmergencyAgent         — emergency escalation coordination

SAFETY: No agent generates disease diagnoses. All outputs include
the hard-coded disclaimer. Audit trail is written for every agent action.
"""
from app.agents.contracts import (
    RiskLevel, RoutingDecision, AgentName, ActionType,
    PatientContext, OrchestrationResult, get_disclaimer,
)
from app.agents.orchestrator import Orchestrator

__all__ = [
    "Orchestrator",
    "RiskLevel", "RoutingDecision", "AgentName", "ActionType",
    "PatientContext", "OrchestrationResult", "get_disclaimer",
]
