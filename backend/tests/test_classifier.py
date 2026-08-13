"""
Unit tests for the 4-level triage classifier and merge logic.

green | yellow | orange | red
DISCLAIMER: Preliminary triage only — NOT a medical diagnosis.
"""
import pytest
from app.risk.classifier import classify_risk_rule_based, merge_results
from app.risk.severity import SeverityResult


# ── RED: emergency escalation ─────────────────────────────────────────────────

def test_red_chest_pain():
    result = classify_risk_rule_based("I have chest pain radiating to my arm", None)
    assert result.severity == "red"
    assert result.escalation_required is True
    assert result.requires_human_review is True
    assert result.confidence >= 0.9
    assert len(result.warning_signs) > 0


def test_red_breathing():
    result = classify_risk_rule_based("difficulty breathing and shortness of breath", None)
    assert result.severity == "red"
    assert result.escalation_required is True


def test_red_stroke():
    result = classify_risk_rule_based("face drooping and slurred speech suddenly", None)
    assert result.severity == "red"
    assert result.escalation_required is True


def test_red_seizure():
    result = classify_risk_rule_based("patient had a seizure and is unconscious", None)
    assert result.severity == "red"


def test_red_snake_bite():
    result = classify_risk_rule_based("snake bite on the leg", None)
    assert result.severity == "red"


# ── ORANGE: same-day evaluation ───────────────────────────────────────────────

def test_orange_fever_3_days():
    result = classify_risk_rule_based("fever for 5 days high persistent", None)
    assert result.severity == "orange"
    assert result.requires_human_review is True
    assert result.escalation_required is False


def test_orange_confusion():
    result = classify_risk_rule_based("patient is confused and disoriented since this morning", None)
    assert result.severity == "orange"


def test_orange_uncontrolled_diabetes():
    result = classify_risk_rule_based("blood sugar high, diabetes uncontrolled", None)
    assert result.severity == "orange"


# ── YELLOW: medical consultation recommended ──────────────────────────────────

def test_yellow_single_flag():
    result = classify_risk_rule_based("I have high fever since yesterday", None)
    assert result.severity == "yellow"
    assert result.escalation_required is False
    assert result.requires_human_review is True


def test_yellow_multiple_flags():
    result = classify_risk_rule_based("high fever and vomiting and abdominal pain", None)
    assert result.severity == "yellow"


def test_yellow_jaundice():
    result = classify_risk_rule_based("yellow eyes and fever", None)
    assert result.severity == "yellow"


# ── GREEN: routine self-care ──────────────────────────────────────────────────

def test_green_mild():
    result = classify_risk_rule_based("mild runny nose and slight tiredness", None)
    assert result.severity == "green"
    assert result.escalation_required is False
    assert result.requires_human_review is False


# ── Input handling ────────────────────────────────────────────────────────────

def test_gujarati_input():
    """Gujarati input should not crash — returns a valid severity."""
    result = classify_risk_rule_based("તાવ અને ઉધરસ", None)
    assert result.severity in ("green", "yellow", "orange", "red")


def test_structured_data_passed():
    """Structured symptom dict should extend classification text."""
    structured = {
        "primary": ["chest pain"],
        "associated": ["sweating"],
        "warning_signs": ["radiating to arm"],
        "vital_concerns": [],
        "duration": "30 minutes",
        "severity_reported": "severe",
    }
    result = classify_risk_rule_based("severe pain", structured)
    assert result.severity == "red"


# ── Merge logic ───────────────────────────────────────────────────────────────

def test_merge_higher_severity_wins():
    """Conservative merge: higher severity always wins."""
    green = SeverityResult("green", "mild", ["rest"], [], False, False, 0.9, "rule_based")
    red   = SeverityResult("red", "severe", ["call 108"], ["cardiac"], True, True, 0.7, "ibm_granite")
    merged = merge_results(green, red)
    assert merged.severity == "red"
    assert merged.escalation_required is True


def test_merge_orange_beats_yellow():
    yellow = SeverityResult("yellow", "moderate", ["visit phc"], [], False, True, 0.75, "rule_based")
    orange = SeverityResult("orange", "elevated", ["visit today"], ["fever 4d"], False, True, 0.80, "ibm_granite")
    merged = merge_results(yellow, orange)
    assert merged.severity == "orange"


def test_merge_deduplicates_recommendations():
    r1 = SeverityResult("yellow", "r1", ["rest", "hydrate"], [], False, True, 0.7, "rule_based")
    r2 = SeverityResult("yellow", "r2", ["hydrate", "see doctor"], [], False, True, 0.8, "ibm_granite")
    merged = merge_results(r1, r2)
    assert len(merged.recommendations) == len(set(merged.recommendations))


def test_merge_warning_signs_combined():
    r1 = SeverityResult("red", "r1", [], ["chest pain"], True, True, 0.9, "rule_based")
    r2 = SeverityResult("red", "r2", [], ["cardiac event"], True, True, 0.8, "ibm_granite")
    merged = merge_results(r1, r2)
    assert "chest pain" in merged.warning_signs
    assert "cardiac event" in merged.warning_signs


def test_disclaimer_not_in_classifier():
    """Disclaimer must NOT be generated by the classifier — only by the agent."""
    result = classify_risk_rule_based("chest pain", None)
    assert not hasattr(result, "disclaimer")
