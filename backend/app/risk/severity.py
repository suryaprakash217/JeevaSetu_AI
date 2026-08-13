"""
Severity types and result dataclass.

Four-level triage scale:
  GREEN  — routine guidance / self-care
  YELLOW — healthcare consultation recommended within 24-48h
  ORANGE — prompt medical evaluation required (same day)
  RED    — urgent / emergency escalation — call 108 immediately

DISCLAIMER: This is preliminary triage, NOT medical diagnosis.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

RiskLevel = Literal["green", "yellow", "orange", "red"]

SEVERITY_ORDER: dict[str, int] = {
    "green": 0,
    "yellow": 1,
    "orange": 2,
    "red": 3,
}

SEVERITY_LABELS: dict[str, dict[str, str]] = {
    "green": {
        "en": "Low Risk — Routine Guidance",
        "gu": "ઓછું જોખમ — સામાન્ય માર્ગદર્શન",
        "hi": "कम जोखिम — सामान्य मार्गदर्शन",
    },
    "yellow": {
        "en": "Moderate Risk — Consultation Recommended",
        "gu": "મધ્યમ જોખમ — સલાહ જરૂરી",
        "hi": "मध्यम जोखिम — परामर्श आवश्यक",
    },
    "orange": {
        "en": "Elevated Risk — Prompt Evaluation Required",
        "gu": "વધુ જોખમ — ઝડપી મૂલ્યાંકન જરૂરી",
        "hi": "बढ़ा हुआ जोखिम — तत्काल मूल्यांकन आवश्यक",
    },
    "red": {
        "en": "High Risk — Emergency — Call 108",
        "gu": "ઉચ્ચ જોખમ — ઈમરજન્સી — ૧૦૮ ડાયલ કરો",
        "hi": "उच्च जोखिम — आपातकाल — 108 डायल करें",
    },
}


@dataclass
class SeverityResult:
    severity: str                          # green | yellow | orange | red
    rationale: str
    recommendations: list[str] = field(default_factory=list)
    warning_signs: list[str] = field(default_factory=list)   # NEW
    escalation_required: bool = False
    requires_human_review: bool = False    # NEW — always True for orange/red
    confidence: float = 0.7
    source: str = "rule_based"             # rule_based | ibm_granite | hybrid
