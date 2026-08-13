"""
Clinical Summary Service
=========================
Generates a clinician-facing pre-consultation brief from triage + patient data.

SAFETY CONTRACT:
  - This service produces a HANDOVER SUMMARY, not a diagnosis.
  - All medical decision-making authority remains with the clinician.
  - The hard-coded safety_note and ai_disclaimer are never AI-generated.
  - IBM Granite is used ONLY to:
      (a) generate the triage narrative (symptom reporting, not interpretation)
      (b) suggest clarification questions for the clinician
  - No diagnosis, no medication recommendation, no treatment plan.

Output fields:
  patient_name, age, sex, village, language_pref, chronic_conditions
  reported_symptoms, symptom_duration, severity_reported  (patient-reported only)
  risk_level, warning_signs, escalation_required          (from triage)
  triage_summary                                          (AI narrative — no diagnosis)
  triage_reasoning                                        (rule-based chain)
  clinician_questions                                     (AI-suggested, for clinician to ask)
  previous_followups, previous_triage_count
  ai_disclaimer (HARD-CODED), safety_note (HARD-CODED)
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

import structlog

logger = structlog.get_logger(__name__)

# ── Hard-coded safety strings — never AI-generated ────────────────────────────

_AI_DISCLAIMER = (
    "⚠️ This is a preliminary AI-assisted triage summary, not a medical diagnosis. "
    "It is based solely on patient-reported symptoms and automated rule-based assessment. "
    "It does not replace clinical examination, investigation, or professional judgment. "
    "Always consult clinical guidelines and apply your own medical expertise."
)

_SAFETY_NOTE = (
    "All clinical decisions, diagnoses, prescriptions, and treatment plans "
    "remain the sole responsibility of the consulting clinician. "
    "This AI summary is a tool to assist — not replace — the clinician's judgment."
)

# ── Fallback questions (used when LLM is unavailable) ────────────────────────

_DEFAULT_QUESTIONS: list[dict[str, str]] = [
    {
        "question": "Can you describe exactly when the symptoms started and how they have changed?",
        "reason": "Clarifying onset and progression helps assess severity trajectory.",
        "urgency": "high",
    },
    {
        "question": "Have you had similar symptoms before, and if so, what was the outcome?",
        "reason": "Differentiates new onset from recurrent or chronic condition exacerbation.",
        "urgency": "medium",
    },
    {
        "question": "Are you currently taking any medicines, herbal remedies, or supplements?",
        "reason": "Identifies potential interactions or treatments already started.",
        "urgency": "medium",
    },
    {
        "question": "Do you have any difficulty accessing the PHC or continuing treatment?",
        "reason": "Rural access barriers affect treatment adherence and follow-up compliance.",
        "urgency": "low",
    },
]


async def _generate_narrative(
    context: dict[str, Any],
    provider,
) -> str:
    """Generate a safe triage narrative via IBM Granite (best-effort)."""
    if provider is None:
        # Build a rule-based narrative
        symptoms = context.get("reported_symptoms", [])
        duration = context.get("symptom_duration") or "unknown duration"
        risk = context.get("risk_level", "yellow").upper()
        warnings = context.get("warning_signs", [])
        chronic = context.get("chronic_conditions", [])

        parts = [
            f"The patient reports: {', '.join(symptoms) if symptoms else 'unspecified symptoms'} "
            f"for {duration}.",
        ]
        if chronic:
            parts.append(f"Relevant chronic conditions: {', '.join(chronic)}.")
        if warnings:
            parts.append(f"Automated triage flagged warning signs: {', '.join(warnings)}.")
        parts.append(
            f"Rule-based triage classification: {risk}. "
            "Clinician review is recommended."
        )
        parts.append("All clinical decisions remain the responsibility of the consulting clinician.")
        return " ".join(parts)

    try:
        from app.ai.base import AIMessage
        from app.ai.prompts import TRIAGE_NARRATIVE_PROMPT
        messages = [
            AIMessage(role="user", content=TRIAGE_NARRATIVE_PROMPT.format(
                context=json.dumps(context, default=str, indent=2)
            )),
        ]
        resp = await provider.complete(messages, temperature=0.15, max_tokens=300)
        return resp.content.strip()
    except Exception as exc:
        logger.warning("clinical_summary.narrative_failed", error=str(exc))
        return await _generate_narrative(context, provider=None)


async def _generate_clinician_questions(
    context: dict[str, Any],
    provider,
) -> list[dict[str, str]]:
    """Generate clarification questions for the clinician via IBM Granite."""
    if provider is None:
        return _DEFAULT_QUESTIONS

    try:
        from app.ai.base import AIMessage
        from app.ai.prompts import CLINICAL_QUESTIONS_PROMPT
        messages = [
            AIMessage(role="user", content=CLINICAL_QUESTIONS_PROMPT.format(
                context=json.dumps(context, default=str, indent=2)
            )),
        ]
        raw = await provider.complete_json(messages, temperature=0.2, max_tokens=600)
        questions = raw.get("questions", [])
        if not isinstance(questions, list) or len(questions) == 0:
            return _DEFAULT_QUESTIONS
        # Validate each question entry
        result = []
        for q in questions[:5]:
            if isinstance(q, dict) and "question" in q:
                result.append({
                    "question": str(q.get("question", "")),
                    "reason": str(q.get("reason", "")),
                    "urgency": q.get("urgency", "medium") if q.get("urgency") in ("high","medium","low") else "medium",
                })
        return result if result else _DEFAULT_QUESTIONS
    except Exception as exc:
        logger.warning("clinical_summary.questions_failed", error=str(exc))
        return _DEFAULT_QUESTIONS


async def build_clinical_summary(
    *,
    consultation_id: str,
    patient: dict[str, Any],                 # from Patient ORM or mock
    triage_session: dict[str, Any] | None,   # most recent triage for this patient
    previous_followups: list[dict[str, Any]],
    previous_triage_count: int,
    last_triage_date: datetime | None,
    provider=None,
    ai_provider_name: str = "rule_based",
) -> dict[str, Any]:
    """
    Build the full clinician-facing summary.
    Called by the teleconsult API before a consultation starts.
    """
    now = datetime.now(timezone.utc)

    # ── Patient section ───────────────────────────────────────────────────────
    patient_id = patient.get("id", "unknown")
    patient_name = patient.get("name", "Unknown")
    age = patient.get("age") or _estimate_age(patient.get("dob"))
    sex = patient.get("sex") or patient.get("gender")
    village = patient.get("village", "Unknown")
    language_pref = patient.get("language_pref", "gu")
    chronic = patient.get("chronic_conditions") or []
    if isinstance(chronic, str):
        import json as _json
        try:
            chronic = _json.loads(chronic)
        except Exception:
            chronic = [chronic]

    # ── Triage section ────────────────────────────────────────────────────────
    ts = triage_session or {}
    structured = ts.get("symptoms_structured") or {}
    reported_symptoms = (
        structured.get("primary", []) + structured.get("associated", [])
    ) or _parse_symptom_raw(ts.get("symptoms_raw", ""))
    symptom_duration = structured.get("duration")
    severity_reported = structured.get("severity_reported")
    risk_level = ts.get("risk_level") or ts.get("severity") or "yellow"
    warning_signs = structured.get("warning_signs", [])
    escalation_required = bool(ts.get("escalation_required", False))
    triage_reasoning = ts.get("reasoning") or []
    if isinstance(triage_reasoning, str):
        triage_reasoning = [triage_reasoning]

    # ── Build context dict for AI calls ──────────────────────────────────────
    ai_context = {
        "patient_name": patient_name,
        "age": age,
        "sex": sex,
        "village": village,
        "chronic_conditions": chronic,
        "reported_symptoms": reported_symptoms,
        "symptom_duration": symptom_duration,
        "severity_reported": severity_reported,
        "risk_level": risk_level,
        "warning_signs": warning_signs,
        "escalation_required": escalation_required,
        "previous_triage_count": previous_triage_count,
    }

    # ── AI calls (best-effort — fallback always available) ────────────────────
    narrative = await _generate_narrative(ai_context, provider)
    questions = await _generate_clinician_questions(ai_context, provider)

    return {
        "consultation_id": consultation_id,
        "patient_id": patient_id,
        "patient_name": patient_name,
        "patient_age": age,
        "patient_sex": sex,
        "patient_village": village,
        "language_pref": language_pref,
        "chronic_conditions": chronic,
        "reported_symptoms": reported_symptoms,
        "symptom_duration": symptom_duration,
        "severity_reported": severity_reported,
        "risk_level": risk_level,
        "warning_signs": warning_signs,
        "escalation_required": escalation_required,
        "triage_summary": narrative,
        "triage_reasoning": triage_reasoning,
        "ai_disclaimer": _AI_DISCLAIMER,     # HARD-CODED
        "previous_followups": previous_followups,
        "previous_triage_count": previous_triage_count,
        "last_triage_date": last_triage_date,
        "clinician_questions": questions,
        "generated_at": now,
        "ai_provider": ai_provider_name,
        "safety_note": _SAFETY_NOTE,         # HARD-CODED
    }


def _estimate_age(dob) -> int | None:
    if not dob:
        return None
    try:
        if isinstance(dob, str):
            from datetime import datetime as _dt
            dob = _dt.fromisoformat(dob)
        now = datetime.now(timezone.utc)
        return int((now - dob.replace(tzinfo=timezone.utc)).days / 365.25)
    except Exception:
        return None


def _parse_symptom_raw(raw: str) -> list[str]:
    """Extract simple symptom keywords from raw text."""
    known = [
        "fever","cough","headache","chest pain","breathlessness","vomiting",
        "diarrhoea","diarrhea","weakness","body ache","rash","dizziness",
        "abdominal pain","nausea","fatigue","sore throat","back pain",
        "joint pain","swelling","bleeding",
    ]
    raw_lower = raw.lower()
    return [s for s in known if s in raw_lower]
