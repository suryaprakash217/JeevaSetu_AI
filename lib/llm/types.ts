/**
 * AIProvider — shared types for the JeevaSetu AI provider abstraction.
 *
 * All AI providers (IBM Granite, Gemini, Groq, Mock) implement the AIProvider
 * interface. No provider-specific types leak outside their own file.
 *
 * Security: all credentials are read server-side only.
 * These types are imported only in server-side code (lib/llm/* and lib/agents/*).
 * They MUST NOT be imported from any "use client" component.
 */

// ─── Core options ──────────────────────────────────────────────────────────────

export interface GenerateOptions {
  /** Sampling temperature. Lower = more deterministic. Default: 0.2 */
  temperature?: number;
  /** Maximum tokens to generate. Default: 2048 */
  maxTokens?: number;
  /** Stop sequences */
  stop?: string[];
}

// ─── Result types ──────────────────────────────────────────────────────────────

/** The provider that ultimately produced a response. */
export type AIProviderName = "granite" | "gemini" | "groq" | "mock";

/** Successful AI response wrapper. */
export interface AIResponse<T = string> {
  /** Parsed output — string for generate(), typed object for generate_structured() */
  result: T;
  /** Which provider produced this response */
  provider: AIProviderName;
  /** Whether this came from the development mock (always explicitly labelled) */
  isMock: boolean;
  /** Raw text returned before any parsing — useful for debugging */
  rawText: string;
  /** Latency in ms */
  latencyMs: number;
}

// ─── Error types ───────────────────────────────────────────────────────────────

export type AIErrorCode =
  | "PROVIDER_UNAVAILABLE"   // credentials missing or network failure
  | "RATE_LIMITED"           // 429 from provider
  | "CONTEXT_TOO_LONG"       // input exceeds model context window
  | "INVALID_RESPONSE"       // model returned unparseable / invalid JSON
  | "SCHEMA_VALIDATION"      // response parsed but failed Zod schema
  | "ALL_PROVIDERS_FAILED"   // every provider in the chain failed
  | "MOCK_MODE_DISABLED"     // mock requested but AI_MOCK_MODE != "true"
  | "UNKNOWN";

export class AIProviderError extends Error {
  readonly code: AIErrorCode;
  readonly provider: AIProviderName | "none";
  readonly retryable: boolean;

  constructor(params: {
    message: string;
    code: AIErrorCode;
    provider?: AIProviderName | "none";
    retryable?: boolean;
    cause?: unknown;
  }) {
    super(params.message);
    this.name = "AIProviderError";
    this.code = params.code;
    this.provider = params.provider ?? "none";
    this.retryable = params.retryable ?? false;
    if (params.cause) this.cause = params.cause;
  }
}

// ─── AIProvider interface ──────────────────────────────────────────────────────

/**
 * All AI providers implement this interface.
 *
 * Methods:
 *   generate()            — free-text generation
 *   generate_structured() — JSON generation, validated against a Zod schema
 *   classify()            — classification into a set of enum values
 *   summarize()           — structured summarisation helper (thin wrapper)
 *
 * Errors:
 *   - All methods throw AIProviderError — callers must catch and handle.
 *   - If the provider is unavailable, throws with code PROVIDER_UNAVAILABLE.
 *   - If credentials are missing, throws with code PROVIDER_UNAVAILABLE (not silently falls back).
 *   - Mock mode throws MOCK_MODE_DISABLED if AI_MOCK_MODE env var is not "true".
 */
export interface AIProvider {
  readonly name: AIProviderName;
  /** Returns true if this provider is configured and available. */
  isAvailable(): boolean;

  /**
   * Generate free-text from a system + user prompt pair.
   * Never throws silently — always propagates AIProviderError.
   */
  generate(
    systemPrompt: string,
    userMessage: string,
    opts?: GenerateOptions
  ): Promise<AIResponse<string>>;

  /**
   * Generate structured JSON output, parsed and validated against a Zod schema.
   * @param schema — a Zod schema (z.ZodType). Validation is enforced; throws SCHEMA_VALIDATION on failure.
   */
  generate_structured<T>(
    systemPrompt: string,
    userMessage: string,
    schema: import("zod").ZodType<T>,
    opts?: GenerateOptions
  ): Promise<AIResponse<T>>;

  /**
   * Classify input into one of the provided labels.
   * Returns the matched label + a confidence score 0–1.
   */
  classify(
    input: string,
    labels: string[],
    context?: string,
    opts?: GenerateOptions
  ): Promise<AIResponse<{ label: string; confidence: number; reasoning: string }>>;

  /**
   * Produce a structured summary following a given JSON schema.
   * This is a thin wrapper over generate_structured() with a summarisation preamble.
   */
  summarize<T>(
    content: string,
    schema: import("zod").ZodType<T>,
    instruction?: string,
    opts?: GenerateOptions
  ): Promise<AIResponse<T>>;
}
