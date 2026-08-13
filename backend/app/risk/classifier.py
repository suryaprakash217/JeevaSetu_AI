"""
Risk classification — rule-based fast path.

Four-level scale: green | yellow | orange | red
Runs without any AI call — used as offline fallback and safety floor.

DISCLAIMER: Preliminary triage only — NOT a medical diagnosis.
"""
from __future__ import annotations

import re
from typing import Any

from app.risk.severity import SeverityResult, SEVERITY_ORDER


# ── RED: Immediate emergency ──────────────────────────────────────────────────

_RED_FLAG_RULES: list[dict[str, Any]] = [
    {
        "id": "cardiac",
        "patterns": [
            r"chest\s*pain", r"radiating.*arm", r"jaw.*pain.*chest",
            r"chest.*pressure", r"myocardial", r"\bMI\b",
        ],
        "rationale": "Chest pain with possible radiation indicates a potential cardiac emergency.",
        "warning_signs": ["chest pain", "possible cardiac event"],
        "action": "Call 108 immediately. Do not walk — rest in a comfortable position.",
    },
    {
        "id": "breathing",
        "patterns": [
            r"difficult.*breath", r"can.?t\s*breath", r"breathless",
            r"shortness\s*of\s*breath", r"respiratory\s*distress",
        ],
        "rationale": "Severe breathing difficulty requires immediate emergency assessment.",
        "warning_signs": ["severe breathing difficulty"],
        "action": "Call 108 immediately. Sit upright. Do not lie flat.",
    },
    {
        "id": "altered_consciousness",
        "patterns": [
            r"unconscious", r"faint(ed)?", r"seizure", r"convuls",
            r"not\s*respond", r"fitting", r"collapse",
        ],
        "rationale": "Loss of consciousness or seizures are neurological emergencies.",
        "warning_signs": ["altered consciousness", "seizure / convulsion"],
        "action": "Call 108 immediately. Place in recovery position. Do not give anything by mouth.",
    },
    {
        "id": "stroke",
        "patterns": [
            r"sudden\s*weakness", r"face\s*droop", r"slurred\s*speech",
            r"sudden.*severe.*headache", r"arm.*weak.*one\s*side", r"FAST",
        ],
        "rationale": "Sudden neurological symptoms match stroke warning signs (FAST).",
        "warning_signs": ["possible stroke (FAST signs)"],
        "action": "FAST assessment. Call 108 immediately. Note the time symptoms started.",
    },
    {
        "id": "haemorrhage",
        "patterns": [
            r"heavy\s*bleed", r"blood.*stool", r"blood.*urine",
            r"vomit.*blood", r"cough.*blood", r"hematemesis",
        ],
        "rationale": "Significant bleeding requires urgent emergency evaluation.",
        "warning_signs": ["active haemorrhage"],
        "action": "Apply pressure to any external wound. Call 108 immediately.",
    },
    {
        "id": "pregnancy_emergency",
        "patterns": [
            r"pregnant.*bleed", r"labour\s*pain", r"water\s*broke",
            r"contractions", r"pre.?eclampsia", r"fits.*pregnant",
        ],
        "rationale": "Obstetric emergency — requires immediate skilled birth attendant.",
        "warning_signs": ["obstetric emergency"],
        "action": "Contact ASHA worker immediately. Go to nearest PHC/FRU/hospital.",
    },
    {
        "id": "envenomation",
        "patterns": [r"snake\s*bite", r"scorpion\s*sting", r"rabid.*dog.*bite"],
        "rationale": "Envenomation or high-risk animal bite requires immediate antivenom/treatment.",
        "warning_signs": ["envenomation / animal bite"],
        "action": "Go to nearest PHC/hospital immediately. Keep bitten limb immobile.",
    },
    {
        "id": "severe_dehydration_child",
        "patterns": [
            r"no\s*urine.*child", r"sunken\s*eyes.*child",
            r"severe.*diarrhea.*vomit", r"dehydrated.*infant",
        ],
        "rationale": "Severe dehydration, especially in children and infants, is life-threatening.",
        "warning_signs": ["severe dehydration (child/infant)"],
        "action": "Give ORS immediately if conscious. Go to PHC urgently.",
    },
]

# ── ORANGE: Prompt same-day evaluation ────────────────────────────────────────

_ORANGE_FLAG_RULES: list[dict[str, Any]] = [
    {
        "id": "high_fever_3plus_days",
        "patterns": [r"fever.*[3-9]\s*day", r"high.*fever.*[3-9]", r"temperature.*39|40|41"],
        "rationale": "Persistent high fever beyond 3 days may indicate dengue, typhoid, or malaria.",
        "warning_signs": ["high fever > 3 days"],
        "action": "Visit PHC today. Malaria RDT and blood tests may be needed.",
    },
    {
        "id": "altered_mental_status_mild",
        "patterns": [r"confused", r"disoriented", r"very\s*drowsy", r"not\s*waking\s*easily"],
        "rationale": "Altered mental status requires prompt assessment.",
        "warning_signs": ["altered mental status"],
        "action": "Seek medical evaluation today.",
    },
    {
        "id": "severe_pain",
        "patterns": [r"severe.*abdominal.*pain", r"unbearable.*pain", r"worst.*pain"],
        "rationale": "Severe pain requires prompt medical evaluation.",
        "warning_signs": ["severe uncontrolled pain"],
        "action": "Visit PHC or call your ASHA worker immediately.",
    },
    {
        "id": "diabetes_uncontrolled",
        "patterns": [r"blood\s*sugar.*high", r"diabetes.*uncontrolled", r"insulin.*miss"],
        "rationale": "Poorly controlled diabetes can progress to dangerous complications.",
        "warning_signs": ["uncontrolled blood glucose"],
        "action": "Check blood sugar. Visit PHC today for medication review.",
    },
    {
        "id": "child_respiratory",
        "patterns": [r"child.*fast.*breath", r"infant.*wheez", r"baby.*breathing\s*hard"],
        "rationale": "Respiratory distress in a child requires prompt evaluation.",
        "warning_signs": ["child respiratory distress"],
        "action": "Take the child to PHC or hospital today.",
    },
]

# ── YELLOW: Consultation recommended within 24-48h ────────────────────────────

_YELLOW_FLAG_PATTERNS: list[str] = [
    r"high\s*fever", r"fever.*[1-2]\s*day",
    r"persistent\s*cough", r"chest\s*tightness",
    r"abdominal\s*pain", r"vomiting", r"diarrhea", r"diarrhoea",
    r"blood\s*pressure.*high", r"hypertension",
    r"swollen.*feet", r"rash.*fever", r"joint\s*pain.*fever",
    r"yellow.*eyes", r"jaundice",
    r"burning.*urine", r"urinary.*pain",
    r"headache.*fever", r"malaria",
]


# ── Helpers ───────────────────────────────────────────────────────────────────

def _match_any(text: str, patterns: list[str]) -> bool:
    return any(re.search(p, text, re.IGNORECASE) for p in patterns)


def _build_full_text(raw: str, structured: dict[str, Any] | None) -> str:
    if not structured:
        return raw
    parts = [raw]
    parts.extend(structured.get("primary", []))
    parts.extend(structured.get("associated", []))
    parts.extend(structured.get("warning_signs", []))
    parts.extend(structured.get("vital_concerns", []))
    if d := structured.get("duration"):
        parts.append(d)
    if s := structured.get("severity_reported"):
        parts.append(s)
    return " ".join(str(p) for p in parts)


# ── Main classifier ───────────────────────────────────────────────────────────

def classify_risk_rule_based(
    symptoms_raw: str,
    structured: dict[str, Any] | None = None,
) -> SeverityResult:
    full_text = _build_full_text(symptoms_raw, structured)

    # RED
    for rule in _RED_FLAG_RULES:
        if _match_any(full_text, rule["patterns"]):
            return SeverityResult(
                severity="red",
                rationale=rule["rationale"],
                warning_signs=rule["warning_signs"],
                recommendations=[
                    rule["action"],
                    "Contact your ASHA worker immediately.",
                    "Call 108 emergency services.",
                    "Do not wait — seek emergency care now.",
                ],
                escalation_required=True,
                requires_human_review=True,
                confidence=0.92,
                source="rule_based",
            )

    # ORANGE
    for rule in _ORANGE_FLAG_RULES:
        if _match_any(full_text, rule["patterns"]):
            return SeverityResult(
                severity="orange",
                rationale=rule["rationale"],
                warning_signs=rule["warning_signs"],
                recommendations=[
                    rule["action"],
                    "Do not delay — visit a health facility today.",
                    "Contact your ASHA worker for assistance.",
                    "Monitor symptoms closely and return if they worsen rapidly.",
                ],
                escalation_required=False,
                requires_human_review=True,
                confidence=0.80,
                source="rule_based",
            )

    # YELLOW
    yellow_matches = [p for p in _YELLOW_FLAG_PATTERNS if _match_any(full_text, [p])]
    if len(yellow_matches) >= 2:
        return SeverityResult(
            severity="yellow",
            rationale="Multiple moderate symptoms detected requiring professional evaluation.",
            recommendations=[
                "Visit your nearest PHC or ASHA worker within 24 hours.",
                "Monitor symptoms closely — note any worsening.",
                "Stay well hydrated with clean water and ORS if needed.",
                "Do not self-medicate without guidance.",
                "If symptoms worsen rapidly, escalate to ORANGE/RED response.",
            ],
            escalation_required=False,
            requires_human_review=True,
            confidence=0.75,
            source="rule_based",
        )
    if len(yellow_matches) == 1:
        return SeverityResult(
            severity="yellow",
            rationale="A symptom requiring monitoring has been identified.",
            recommendations=[
                "Monitor your condition for 24–48 hours.",
                "Consult your ASHA worker if symptoms persist or worsen.",
                "Stay hydrated and rest.",
            ],
            escalation_required=False,
            requires_human_review=True,
            confidence=0.65,
            source="rule_based",
        )

    # GREEN
    return SeverityResult(
        severity="green",
        rationale="No high-risk symptoms identified. Symptoms appear mild.",
        recommendations=[
            "Rest and stay well-hydrated.",
            "Monitor symptoms over the next 48 hours.",
            "Visit an ASHA worker or PHC if symptoms worsen or persist beyond 3 days.",
        ],
        escalation_required=False,
        requires_human_review=False,
        confidence=0.70,
        source="rule_based",
    )


def merge_results(rule: SeverityResult, llm: SeverityResult) -> SeverityResult:
    """Merge rule-based and LLM results. Higher severity always wins (conservative)."""
    rule_order = SEVERITY_ORDER.get(rule.severity, 0)
    llm_order = SEVERITY_ORDER.get(llm.severity, 0)
    winner = rule if rule_order >= llm_order else llm

    # Deduplicate and cap recommendations
    all_recs = list(dict.fromkeys(rule.recommendations + llm.recommendations))[:6]
    # Merge warning signs
    all_warnings = list(dict.fromkeys(rule.warning_signs + llm.warning_signs))

    return SeverityResult(
        severity=winner.severity,
        rationale=llm.rationale or rule.rationale,
        recommendations=all_recs,
        warning_signs=all_warnings,
        escalation_required=winner.escalation_required,
        requires_human_review=winner.severity in ("yellow", "orange", "red"),
        confidence=max(rule.confidence, llm.confidence),
        source="hybrid",
    )
