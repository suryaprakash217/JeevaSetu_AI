import { checkRedFlags, YELLOW_FLAG_PATTERNS } from "./red-flags";
import type { SeverityLevel, TriageResult, StructuredSymptoms } from "./severity-levels";
import { TRIAGE_DISCLAIMER } from "@/lib/utils/i18n";
import type { Locale } from "@/lib/utils/i18n";

/**
 * Rule-based risk classifier — runs without LLM call.
 * Used as fast path and offline fallback.
 *
 * DISCLAIMER: This is a preliminary triage tool only.
 * It does NOT diagnose disease or replace medical advice.
 */
export function classifyRiskRuleBased(
  symptomsText: string,
  structured: StructuredSymptoms | null,
  locale: Locale = "gu"
): TriageResult {
  const allText = buildFullText(symptomsText, structured);

  // ── Red flag check (→ RED severity) ──────────────────────────────────────
  const redFlags = checkRedFlags(allText);
  if (redFlags.length > 0) {
    const rule = redFlags[0];
    return {
      severity: "RED",
      rationale: `Red flag detected: ${rule.rationale}`,
      recommendations: [
        rule.action,
        "Contact ASHA worker immediately.",
        "Call 108 for emergency ambulance.",
      ],
      disclaimer: TRIAGE_DISCLAIMER[locale],
      escalationRequired: true,
      confidence: 0.92,
      source: "rule-based",
    };
  }

  // ── Yellow flag check (→ YELLOW severity) ────────────────────────────────
  const yellowMatches = YELLOW_FLAG_PATTERNS.filter((p) => p.test(allText));
  if (yellowMatches.length >= 2) {
    return {
      severity: "YELLOW",
      rationale: "Multiple moderate-risk symptoms detected that require medical attention.",
      recommendations: [
        "Visit your nearest PHC or ASHA worker within 24 hours.",
        "Monitor symptoms closely.",
        "Stay hydrated and rest.",
        "If symptoms worsen, seek immediate care.",
      ],
      disclaimer: TRIAGE_DISCLAIMER[locale],
      escalationRequired: false,
      confidence: 0.75,
      source: "rule-based",
    };
  }

  if (yellowMatches.length === 1) {
    return {
      severity: "YELLOW",
      rationale: "A symptom requiring monitoring has been identified.",
      recommendations: [
        "Monitor your condition over the next 24–48 hours.",
        "Consult your ASHA worker if symptoms persist or worsen.",
        "Stay hydrated and rest.",
      ],
      disclaimer: TRIAGE_DISCLAIMER[locale],
      escalationRequired: false,
      confidence: 0.65,
      source: "rule-based",
    };
  }

  // ── Green (low risk) ─────────────────────────────────────────────────────
  return {
    severity: "GREEN",
    rationale: "No high-risk symptoms identified. Symptoms appear mild.",
    recommendations: [
      "Rest and stay well-hydrated.",
      "Monitor symptoms over the next 48 hours.",
      "Visit an ASHA worker or PHC if symptoms worsen or do not improve within 3 days.",
    ],
    disclaimer: TRIAGE_DISCLAIMER[locale],
    escalationRequired: false,
    confidence: 0.7,
    source: "rule-based",
  };
}

/** Merge symptom text from raw input and structured extraction */
function buildFullText(raw: string, structured: StructuredSymptoms | null): string {
  if (!structured) return raw;
  return [
    raw,
    ...(structured.primary ?? []),
    ...(structured.associated ?? []),
    ...(structured.vital_concerns ?? []),
    structured.duration ?? "",
    structured.severity_reported ?? "",
  ].join(" ");
}

/**
 * Merge LLM result with rule-based result.
 * Red always wins; higher confidence of equal severity wins.
 */
export function mergeResults(ruleBased: TriageResult, llmBased: TriageResult): TriageResult {
  const SEVERITY_ORDER: Record<SeverityLevel, number> = { GREEN: 0, YELLOW: 1, RED: 2 };

  const winnerByRules =
    SEVERITY_ORDER[ruleBased.severity] >= SEVERITY_ORDER[llmBased.severity]
      ? ruleBased
      : llmBased;

  return {
    ...winnerByRules,
    rationale: llmBased.rationale || ruleBased.rationale,
    recommendations: deduplicateArray([
      ...ruleBased.recommendations,
      ...llmBased.recommendations,
    ]).slice(0, 5),
    source: "hybrid",
    confidence: Math.max(ruleBased.confidence, llmBased.confidence),
  };
}

function deduplicateArray(arr: string[]): string[] {
  return [...new Set(arr)];
}
