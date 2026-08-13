/**
 * AI Provider Registry — JeevaSetu AI
 *
 * Single source of truth for provider selection and fallback chaining.
 *
 * Priority order (first available wins):
 *   1. IBM Granite   — if IBM_CLOUD_API_KEY + IBM_PROJECT_ID are set
 *   2. Gemini        — if GOOGLE_GENERATIVE_AI_API_KEY is set
 *   3. Groq          — if GROQ_API_KEY is set
 *   4. Mock          — ONLY if AI_MOCK_MODE=true (never in production)
 *
 * If no provider is available, callWithFallback() throws AIProviderError
 * with code ALL_PROVIDERS_FAILED — never returns a response pretending AI ran.
 *
 * Security:
 *   - All credential checks happen server-side via isAvailable().
 *   - This module must NOT be imported from any "use client" component.
 */

import type { AIProvider, AIResponse, GenerateOptions } from "./types";
import { AIProviderError } from "./types";
import { graniteProvider } from "./providers/granite";
import { geminiProvider } from "./providers/gemini";
import { groqProvider } from "./providers/groq";
import { mockProvider } from "./providers/mock";

// ─── Ordered provider chain ───────────────────────────────────────────────────

/**
 * Returns providers in priority order, filtered to only those that are
 * currently available (i.e. whose required env vars are present).
 *
 * Never includes Mock unless AI_MOCK_MODE=true.
 */
export function getAvailableProviders(): AIProvider[] {
  const candidates: AIProvider[] = [
    graniteProvider,
    geminiProvider,
    groqProvider,
  ];

  const available = candidates.filter((p) => p.isAvailable());

  // Mock appended last — only when explicitly enabled
  if (mockProvider.isAvailable()) {
    available.push(mockProvider);
  }

  return available;
}

/**
 * Returns the highest-priority available provider.
 * Throws AIProviderError(ALL_PROVIDERS_FAILED) if none are configured.
 *
 * Callers that only need one provider can use this directly.
 */
export function getAIProvider(): AIProvider {
  const providers = getAvailableProviders();
  if (providers.length === 0) {
    throw new AIProviderError({
      message:
        "No AI provider is configured. " +
        "Set IBM_CLOUD_API_KEY+IBM_PROJECT_ID (Granite), " +
        "GOOGLE_GENERATIVE_AI_API_KEY (Gemini), " +
        "GROQ_API_KEY (Groq), " +
        "or AI_MOCK_MODE=true (development mock only).",
      code: "ALL_PROVIDERS_FAILED",
      provider: "none",
      retryable: false,
    });
  }
  return providers[0];
}

// ─── callWithFallback ─────────────────────────────────────────────────────────

/**
 * Tries providers in priority order until one succeeds.
 *
 * @param fn — A function that accepts an AIProvider and returns an AIResponse.
 *             Will be called once per provider until success.
 *
 * Throws AIProviderError(ALL_PROVIDERS_FAILED) if every provider fails.
 * Each intermediate failure is logged but not thrown.
 *
 * Usage:
 *   const response = await callWithFallback((p) =>
 *     p.generate_structured(systemPrompt, userMsg, MySchema)
 *   );
 */
export async function callWithFallback<T>(
  fn: (provider: AIProvider) => Promise<AIResponse<T>>
): Promise<AIResponse<T>> {
  const providers = getAvailableProviders();

  if (providers.length === 0) {
    throw new AIProviderError({
      message:
        "No AI provider is configured. " +
        "Set IBM_CLOUD_API_KEY+IBM_PROJECT_ID (Granite), " +
        "GOOGLE_GENERATIVE_AI_API_KEY (Gemini), " +
        "GROQ_API_KEY (Groq), " +
        "or AI_MOCK_MODE=true (development mock only).",
      code: "ALL_PROVIDERS_FAILED",
      provider: "none",
      retryable: false,
    });
  }

  const errors: Array<{ provider: string; message: string }> = [];

  for (const provider of providers) {
    try {
      const result = await fn(provider);
      // Log successful fallover for observability
      if (providers[0] !== provider) {
        console.info(
          `[AIRegistry] Used fallback provider "${provider.name}" ` +
            `(primary "${providers[0].name}" unavailable)`
        );
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ provider: provider.name, message: msg });
      console.warn(`[AIRegistry] Provider "${provider.name}" failed: ${msg}`);
    }
  }

  // All providers exhausted
  const summary = errors
    .map((e) => `${e.provider}: ${e.message.slice(0, 120)}`)
    .join(" | ");

  throw new AIProviderError({
    message: `All AI providers failed. Attempts: ${summary}`,
    code: "ALL_PROVIDERS_FAILED",
    provider: "none",
    retryable: false,
  });
}

// ─── Convenience wrappers ─────────────────────────────────────────────────────

/** Generate free text using the best available provider. */
export async function generate(
  systemPrompt: string,
  userMessage: string,
  opts?: GenerateOptions
): Promise<AIResponse<string>> {
  return callWithFallback((p) => p.generate(systemPrompt, userMessage, opts));
}

/** Generate structured JSON using the best available provider. */
export async function generate_structured<T>(
  systemPrompt: string,
  userMessage: string,
  schema: import("zod").ZodType<T>,
  opts?: GenerateOptions
): Promise<AIResponse<T>> {
  return callWithFallback((p) =>
    p.generate_structured(systemPrompt, userMessage, schema, opts)
  );
}

/** Classify input using the best available provider. */
export async function classify(
  input: string,
  labels: string[],
  context?: string,
  opts?: GenerateOptions
): Promise<AIResponse<{ label: string; confidence: number; reasoning: string }>> {
  return callWithFallback((p) => p.classify(input, labels, context, opts));
}

/** Summarize content using the best available provider. */
export async function summarize<T>(
  content: string,
  schema: import("zod").ZodType<T>,
  instruction?: string,
  opts?: GenerateOptions
): Promise<AIResponse<T>> {
  return callWithFallback((p) => p.summarize(content, schema, instruction, opts));
}
