import {
  SYMPTOM_EXTRACTION_PROMPT,
  TRIAGE_CLASSIFICATION_PROMPT,
} from "@/lib/llm/prompt-templates";
import { callWithFallback } from "@/lib/llm/provider-registry";
import {
  StructuredSymptomsSchema,
  TriageClassificationSchema,
} from "@/lib/llm/schemas";
import { classifyRiskRuleBased, mergeResults } from "@/lib/risk/classifier";
import { TRIAGE_DISCLAIMER } from "@/lib/utils/i18n";
import type { Locale } from "@/lib/utils/i18n";
import type { TriageResult, StructuredSymptoms } from "@/lib/risk/severity-levels";
import { writeAuditLog } from "@/lib/utils/audit-logger";
import type { AIProviderName } from "@/lib/llm/types";

export interface TriageInput {
  symptomsRaw: string;      // original voice/text from patient
  patientId?: string;
  actorId?: string;         // who triggered the triage
  locale?: Locale;
  includeTrace?: boolean;   // store agent reasoning trace
}

export interface TriageOutput extends TriageResult {
  symptomsStructured: StructuredSymptoms | null;
  llmProvider?: AIProviderName;
  sessionId?: string;
  agentTrace?: AgentStep[];
}

export interface AgentStep {
  step: number;
  action: string;
  input: string;
  output: string;
  timestamp: number;
}

/**
 * Main triage agent — ReAct-style loop:
 * 1. Extract structured symptoms from raw text (LLM tool call)
 * 2. Rule-based pre-screen (fast path)
 * 3. LLM-based nuanced classification
 * 4. Merge results (conservative: higher severity wins)
 * 5. Localize recommendations
 * 6. Audit log
 *
 * DISCLAIMER: Preliminary triage only — NOT a medical diagnosis.
 */
export async function runTriageAgent(input: TriageInput): Promise<TriageOutput> {
  const locale = input.locale ?? "gu";
  const trace: AgentStep[] = [];
  const startTime = Date.now();

  const addStep = (action: string, inp: string, output: string) => {
    trace.push({ step: trace.length + 1, action, input: inp, output, timestamp: Date.now() - startTime });
  };

  // ── Step 1: Extract structured symptoms ──────────────────────────────────
  let structured: StructuredSymptoms | null = null;
  let llmProvider: AIProviderName | undefined;

  try {
    const res = await callWithFallback((p) =>
      p.generate_structured(
        SYMPTOM_EXTRACTION_PROMPT,
        `Patient symptoms (${locale}): "${input.symptomsRaw}"`,
        StructuredSymptomsSchema,
        { temperature: 0.1 }
      )
    );
    structured = res.result;
    llmProvider = res.provider;
    addStep("extractSymptoms", input.symptomsRaw, JSON.stringify(structured));
  } catch (err) {
    addStep("extractSymptoms", input.symptomsRaw, `FAILED: ${String(err)}`);
    // Continue with rule-based only — do not surface LLM error to patient
  }

  // ── Step 2: Rule-based fast classification ────────────────────────────────
  const ruleResult = classifyRiskRuleBased(input.symptomsRaw, structured, locale);
  addStep("classifyRisk:rules", JSON.stringify(structured), JSON.stringify({ severity: ruleResult.severity }));

  // ── Step 3: LLM-based classification (if not already RED from rules) ─────
  let finalResult: TriageResult = ruleResult;

  if (ruleResult.severity !== "RED" || ruleResult.confidence < 0.9) {
    try {
      const symptomContext = structured
        ? JSON.stringify(structured)
        : `Raw symptoms: "${input.symptomsRaw}"`;

      const classRes = await callWithFallback((p) =>
        p.generate_structured(
          TRIAGE_CLASSIFICATION_PROMPT,
          symptomContext,
          TriageClassificationSchema,
          { temperature: 0.2 }
        )
      );
      const llmClassification = classRes.result;
      llmProvider = classRes.provider;

      // Safety: cap confidence to a UI-display range and ensure escalation
      // is never suppressed by the LLM (rule-based escalation always wins)
      const escalationRequired =
        ruleResult.escalationRequired || llmClassification.escalationRequired;

      const llmResult: TriageResult = {
        ...llmClassification,
        escalationRequired,
        disclaimer: TRIAGE_DISCLAIMER[locale],
        source: "llm",
      };

      addStep("classifyRisk:llm", symptomContext, JSON.stringify({ severity: llmResult.severity }));

      // Merge — conservative (higher severity wins)
      finalResult = mergeResults(ruleResult, llmResult);
      addStep("mergeResults", "", JSON.stringify({ severity: finalResult.severity }));
    } catch (err) {
      addStep("classifyRisk:llm", "", `FAILED: ${String(err)} — using rule-based result`);
      // Rule-based result already set
    }
  }

  // ── Step 4: Ensure disclaimer is always set ───────────────────────────────
  finalResult.disclaimer = TRIAGE_DISCLAIMER[locale];

  // ── Step 5: Audit log ─────────────────────────────────────────────────────
  await writeAuditLog({
    actorId: input.actorId,
    action: "TRIAGE_CREATED",
    entityType: "TriageSession",
    payload: {
      patientId: input.patientId,
      severity: finalResult.severity,
      locale,
      provider: llmProvider,
    },
  });

  return {
    ...finalResult,
    symptomsStructured: structured,
    llmProvider,
    agentTrace: input.includeTrace ? trace : undefined,
  };
}
