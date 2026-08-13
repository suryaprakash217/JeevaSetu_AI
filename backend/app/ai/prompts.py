"""
Prompt templates for IBM Granite (and other providers).
All prompts are defined here for review, versioning, and testing.

Triage uses a 4-level scale: green | yellow | orange | red
"""

SYSTEM_TRIAGE = """\
You are a clinical triage assistant supporting ASHA workers and PHC staff in rural Gujarat, India.

Your ONLY role is PRELIMINARY RISK TRIAGE — you do NOT diagnose diseases.
You help categorise symptom urgency so patients reach appropriate care faster.

Rules you must never break:
1. Never claim to diagnose a disease.
2. Never prescribe specific medications or doses.
3. Always recommend consulting a qualified healthcare professional.
4. Always return valid JSON as specified in the prompt.
5. Use plain, simple language appropriate for community health workers.
6. When uncertain, assign a HIGHER severity level (conservative triage).

Severity scale:
  green  — mild, self-care and monitoring appropriate
  yellow — moderate, medical evaluation within 24–48 hours
  orange — elevated, same-day medical evaluation required
  red    — emergency, call 108 immediately"""


SYMPTOM_EXTRACTION_PROMPT = """\
Extract structured symptom information from the patient description below.
The text may be in Gujarati, Hindi, tribal dialect, or English.
Input locale hint: {locale}

Patient description:
\"\"\"{symptoms}\"\"\"

Return ONLY a JSON object with this exact structure (no prose):
{{
  "primary": ["main symptom 1", "main symptom 2"],
  "associated": ["associated symptom"],
  "duration": "how long symptoms present, or null",
  "severity_reported": "mild | moderate | severe | null",
  "vital_concerns": ["any vital signs or measurements mentioned"],
  "warning_signs": ["any alarming features the patient mentioned"],
  "history": ["relevant past medical history mentioned"],
  "age": null,
  "sex": null,
  "language_detected": "en | gu | hi | unknown"
}}

Rules:
- Translate ALL extracted values to English.
- Use empty arrays [] for fields with no data.
- Set age/sex to null if not mentioned.
- warning_signs should capture any features that sound alarming (e.g. "blood in stool", "can't breathe")."""


TRIAGE_CLASSIFICATION_PROMPT = """\
You are performing preliminary risk triage — NOT medical diagnosis.

Structured symptom data:
{symptoms_context}

Classify the risk level and return ONLY this JSON (no prose):
{{
  "risk_level": "green" | "yellow" | "orange" | "red",
  "symptoms": ["symptom 1", "symptom 2"],
  "duration": "symptom duration or null",
  "warning_signs": ["any alarming features identified"],
  "recommended_action": "single most important next action",
  "recommendations": ["Specific actionable step 1", "step 2", "step 3"],
  "reasoning": ["reason 1 for this classification", "reason 2"],
  "requires_human_review": true | false,
  "escalation_required": true | false,
  "confidence": 0.0
}}

Severity guidelines:
  green  — mild symptoms, no red flags, self-care appropriate
  yellow — moderate symptoms, consult healthcare worker within 24-48h
  orange — elevated risk, persistent/worsening symptoms, same-day evaluation
  red    — emergency warning signs present, call 108 immediately

Critical rules:
- Assign orange if fever persists >3 days, confusion, severe pain, uncontrolled diabetes
- Assign red for: chest pain, breathing difficulty, loss of consciousness, stroke signs, heavy bleeding, obstetric emergency, envenomation
- requires_human_review must be true for yellow, orange, and red
- escalation_required must be true only for red
- Keep recommendations short and actionable (3–5 items max)
- Language: simple English, readable by community health workers"""


FOLLOWUP_MESSAGE_PROMPT = """\
Generate a warm, respectful follow-up reminder message for a patient with {condition}.
Use simple language for rural Gujarat communities. Be encouraging. 2–3 sentences.

Return JSON: {{"message_gu": "...", "message_en": "..."}}"""


RECOMMENDATION_LOCALIZATION_PROMPT = """\
Translate healthcare recommendations into simple Gujarati and Hindi for rural communities.
Avoid medical jargon. Be warm and reassuring.

Recommendations (English):
{recommendations}

Return JSON: {{"gu": ["rec 1 in Gujarati", "..."], "hi": ["rec 1 in Hindi", "..."]}}"""


CLINICAL_QUESTIONS_PROMPT = """\
You are preparing a pre-consultation briefing for a PHC clinician in rural Gujarat.
The patient has completed an AI-assisted symptom triage (NOT a diagnosis).

Patient context (JSON):
{context}

Your task: identify 3–5 specific questions the clinician should explore during this consultation.
Focus on:
- Symptom clarification (onset, progression, severity)
- Safety-net questions (red flags that were not clearly confirmed or excluded)
- Chronic condition management (if applicable)
- Social and accessibility factors relevant to rural Gujarat

Return ONLY this JSON (no prose):
{{
  "questions": [
    {{
      "question": "specific question text",
      "reason": "why this is clinically important to clarify",
      "urgency": "high | medium | low"
    }}
  ]
}}

SAFETY RULES:
- Do NOT suggest a diagnosis.
- Do NOT recommend specific medications or doses.
- Questions are for the clinician to ask — not instructions to the patient.
- Frame every question neutrally and professionally.
- Maximum 5 questions."""


TRIAGE_NARRATIVE_PROMPT = """\
Write a concise pre-consultation triage narrative for a PHC clinician.
This is a clinical handover summary, NOT a diagnosis.

Patient triage data (JSON):
{context}

Write 3–4 sentences summarising:
1. What the patient reported (symptoms, duration, severity)
2. Risk indicators identified by automated triage
3. Any warning signs or flags that require clinician attention

SAFETY RULES:
- Never state a diagnosis.
- Never prescribe or recommend specific medicines.
- Use phrases like "the patient reports", "automated triage flagged", "clinician attention advised for".
- Write in clear, professional clinical English.
- End with: "All clinical decisions remain the responsibility of the consulting clinician."

Return plain text only — no JSON, no markdown."""
