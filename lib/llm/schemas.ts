/**
 * Zod schemas for every structured AI response in JeevaSetu AI.
 *
 * Rules:
 *   - Every schema has a .safeParse() call site in validate().
 *   - No AI response is used before passing through its schema.
 *   - Partial fields are rejected by default — use .optional() explicitly.
 *   - Enum values are locked — the AI cannot invent new severity levels, etc.
 */

import { z } from "zod";

// ─── Shared primitives ─────────────────────────────────────────────────────────

export const SeverityLevelSchema = z.enum(["GREEN", "YELLOW", "RED"]);

// ─── Symptom extraction ────────────────────────────────────────────────────────

export const StructuredSymptomsSchema = z.object({
  primary: z.array(z.string()).min(1).describe("Main presenting complaints"),
  associated: z.array(z.string()).default([]).describe("Associated symptoms"),
  duration: z.string().nullable().optional().describe("Duration as reported by patient"),
  severity_reported: z.enum(["mild", "moderate", "severe"]).nullable().optional(),
  vital_concerns: z.array(z.string()).default([]).describe("Any vitals mentioned"),
  history: z.array(z.string()).default([]).describe("Relevant history items"),
});

export type StructuredSymptomsOutput = z.infer<typeof StructuredSymptomsSchema>;

// ─── Triage classification ─────────────────────────────────────────────────────

export const TriageClassificationSchema = z.object({
  severity: SeverityLevelSchema,
  rationale: z.string().min(20).max(800).describe("Plain-language rationale (2–4 sentences)"),
  recommendations: z.array(z.string().min(5)).min(1).max(8),
  escalationRequired: z.boolean(),
  confidence: z.number().min(0).max(1),
});

export type TriageClassificationOutput = z.infer<typeof TriageClassificationSchema>;

// ─── Follow-up message generation ─────────────────────────────────────────────

export const FollowupMessageSchema = z.object({
  messageGu: z.string().min(10).max(500).describe("Gujarati message"),
  messageEn: z.string().min(10).max(500).describe("English message"),
});

export type FollowupMessageOutput = z.infer<typeof FollowupMessageSchema>;

// ─── Clinician summary ─────────────────────────────────────────────────────────

export const ClinicianSummarySchema = z.object({
  patientSnapshot: z.object({
    age: z.string(),
    gender: z.string(),
    chronicConditions: z.array(z.string()),
    village: z.string(),
  }),
  reportedSymptoms: z.object({
    primary: z.array(z.string()),
    associated: z.array(z.string()).default([]),
    duration: z.string().nullable().optional(),
    patientReportedSeverity: z.string().nullable().optional(),
  }),
  riskIndicators: z.array(z.string()),
  previousFollowUps: z.array(z.string()).default([]),
  triageSummary: z.string().min(20).max(600),
  questionsForClinician: z.array(z.string()).min(1).max(8),
  disclaimer: z.string(),
});

export type ClinicianSummaryOutput = z.infer<typeof ClinicianSummarySchema>;

// ─── Recommendation localisation ─────────────────────────────────────────────

export const LocalisedRecommendationsSchema = z.object({
  gu: z.array(z.string()).min(1),
  hi: z.array(z.string()).min(1),
});

export type LocalisedRecommendationsOutput = z.infer<typeof LocalisedRecommendationsSchema>;

// ─── Generic classifier output ────────────────────────────────────────────────

export const ClassifierOutputSchema = z.object({
  label: z.string().min(1),
  confidence: z.number().min(0).max(1),
  reasoning: z.string().default(""),
});

export type ClassifierOutput = z.infer<typeof ClassifierOutputSchema>;

// ─── validate() helper ────────────────────────────────────────────────────────

import { AIProviderError } from "./types";

/**
 * Validate an AI response against a Zod schema.
 * Throws AIProviderError with code SCHEMA_VALIDATION on failure.
 * Returns the parsed, typed output on success.
 */
export function validate<T>(
  raw: unknown,
  schema: z.ZodType<T>,
  providerName: import("./types").AIProviderName = "granite"
): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new AIProviderError({
      message: `AI response failed schema validation: ${issues}`,
      code: "SCHEMA_VALIDATION",
      provider: providerName,
      retryable: true,
    });
  }
  return result.data;
}

/**
 * Parse JSON text safely, then validate.
 * Handles markdown code fences that some models wrap JSON in.
 */
export function parseAndValidate<T>(
  rawText: string,
  schema: z.ZodType<T>,
  providerName: import("./types").AIProviderName = "granite"
): T {
  // Strip markdown code fences
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AIProviderError({
      message: `AI response is not valid JSON. First 200 chars: ${cleaned.slice(0, 200)}`,
      code: "INVALID_RESPONSE",
      provider: providerName,
      retryable: true,
    });
  }

  return validate(parsed, schema, providerName);
}
