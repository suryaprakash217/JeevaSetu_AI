/**
 * Prompt templates and the unified LLM call helper for JeevaSetu AI.
 *
 * All LLM calls go through callWithFallback() from the provider registry.
 * Provider selection order: Granite → Gemini → Groq → Mock.
 *
 * The old callLLMWithFallback() is retained as a thin backward-compatible
 * wrapper so existing callers continue to compile without change.
 * It returns { result, provider } where provider is the AIProviderName
 * of whatever provider ultimately responded.
 */

import { callWithFallback, generate_structured } from "./provider-registry";
import type { AIProviderName, AIResponse } from "./types";
import type { z } from "zod";

// ─── Unified structured-JSON call ─────────────────────────────────────────────

/**
 * Backward-compatible wrapper used by triage-agent and followup-agent.
 *
 * Returns { result: T, provider: AIProviderName } on success.
 * Throws AIProviderError (code ALL_PROVIDERS_FAILED) when no provider works.
 *
 * Callers do NOT need to update their signature — provider now includes
 * "granite" and "mock" in addition to "gemini" / "groq".
 */
export async function callLLMWithFallback<T>(
  systemPrompt: string,
  userMessage: string,
  opts: { temperature?: number } = {}
): Promise<{ result: T; provider: AIProviderName }> {
  const schema = {
    // Runtime-less pass-through schema — raw JSON.parse, typed cast.
    // Validated at schema layer by each agent individually.
    safeParse: (v: unknown) => ({ success: true as const, data: v as T }),
  } as z.ZodType<T>;

  const response: AIResponse<T> = await callWithFallback((p) =>
    p.generate_structured(systemPrompt, userMessage, schema, {
      temperature: opts.temperature,
    })
  );

  return { result: response.result, provider: response.provider };
}

// ─── Typed structured call (preferred for new code) ───────────────────────────

/**
 * Call the best available provider with a real Zod schema.
 * This is the preferred path — it validates the AI response before returning.
 */
export { generate_structured as callStructured };

// ─── Prompt Templates ─────────────────────────────────────────────────────────

export const SYMPTOM_EXTRACTION_PROMPT = `
You are a medical intake assistant for a rural healthcare platform in India.
Your job is to extract structured symptom information from a patient's description.
The text may be in Gujarati, Hindi, or English.

Extract and return a JSON object with this exact structure:
{
  "primary": ["main complaint 1", "main complaint 2"],
  "associated": ["associated symptom 1"],
  "duration": "how long symptoms have been present",
  "severity_reported": "mild | moderate | severe",
  "vital_concerns": ["any vital signs or measurements mentioned"],
  "history": ["any relevant history mentioned"]
}

All extracted values should be in English.
If a field has no data, use an empty array [] or null.
`.trim();

export const TRIAGE_CLASSIFICATION_PROMPT = `
You are a clinical triage assistant supporting rural healthcare workers in Gujarat, India.
Your role is to perform PRELIMINARY RISK TRIAGE — NOT medical diagnosis.

You must never diagnose a disease. You provide risk indicators to guide escalation decisions.

Based on the structured symptoms, assess the risk level and return:
{
  "severity": "GREEN" | "YELLOW" | "RED",
  "rationale": "Clear, plain-language explanation of why this severity was assigned (2-3 sentences)",
  "recommendations": ["Specific actionable step 1", "Specific actionable step 2", "..."],
  "escalationRequired": true | false,
  "confidence": 0.0 to 1.0
}

Risk guidelines:
- GREEN: Mild symptoms, no red flags, self-care appropriate
- YELLOW: Moderate symptoms, medical evaluation warranted within 24 hours
- RED: Severe symptoms, red flags present, immediate care required

ALWAYS include a recommendation to consult a healthcare professional.
Keep rationale and recommendations concise and appropriate for non-medical ASHA workers.
`.trim();

export const FOLLOWUP_MESSAGE_PROMPT = `
You are a compassionate healthcare assistant generating follow-up reminder messages
for patients with chronic conditions in rural Gujarat, India.

Generate a warm, respectful follow-up message in Gujarati (Devanagari or Gujarati script).
The message should:
- Be brief (2-3 sentences max)
- Address the patient respectfully
- Remind them about their {{condition}} follow-up
- Encourage them to visit their ASHA worker or PHC
- Be free of medical jargon

Return JSON: { "messageGu": "...", "messageEn": "..." }
`.trim();

export const CLINICIAN_SUMMARY_PROMPT = `
You are a clinical intake assistant preparing a pre-consultation briefing for a physician or nurse practitioner.
Your role is to SUMMARIZE reported patient information for the clinician's attention — you do NOT diagnose, prescribe, or make any medical decisions.

Based on the patient record and AI triage data provided, generate a structured clinical briefing in this exact JSON format:
{
  "patientSnapshot": {
    "age": "computed age or 'Unknown'",
    "gender": "gender or 'Not recorded'",
    "chronicConditions": ["condition 1", "condition 2"],
    "village": "village name"
  },
  "reportedSymptoms": {
    "primary": ["symptom 1", "symptom 2"],
    "associated": ["associated symptom"],
    "duration": "duration string or null",
    "patientReportedSeverity": "mild | moderate | severe | null"
  },
  "riskIndicators": ["risk factor 1 identified from symptoms", "risk factor 2"],
  "previousFollowUps": ["brief summary of relevant past encounters"],
  "triageSummary": "2-3 sentence neutral summary of what the AI triage found — NO diagnosis language",
  "questionsForClinician": [
    "Question 1 the clinician should clarify with the patient",
    "Question 2 based on reported symptoms"
  ],
  "disclaimer": "This summary was automatically generated from patient-reported symptoms and AI triage data. It is informational only. The clinician is solely responsible for all medical decisions, diagnoses, and treatment plans."
}

IMPORTANT RULES:
- Never use diagnosis language (e.g. do not say 'patient has X condition')
- Use phrases like 'patient reports', 'patient describes', 'triage indicates possible'
- Do not suggest specific medications
- Keep all language factual and neutral
- questionsForClinician must be actionable clinical questions
`.trim();

export const RECOMMENDATION_LOCALIZATION_PROMPT = `
You are a translator for rural healthcare communications in Gujarat, India.
Translate the following healthcare recommendations into clear, simple Gujarati.
Use simple vocabulary appropriate for rural communities.
Avoid medical jargon. Be warm and reassuring in tone.

Return JSON: { "gu": ["Gujarati rec 1", "..."], "hi": ["Hindi rec 1", "..."] }
`.trim();
