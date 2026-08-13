/**
 * IBM Granite provider — watsonx.ai REST API
 *
 * Credentials are read exclusively from environment variables.
 * This module must NEVER be imported from any "use client" component.
 *
 * Required environment variables (all server-side only):
 *   IBM_CLOUD_API_KEY    — IBM Cloud API key (IAM)
 *   IBM_PROJECT_ID       — watsonx.ai project ID
 *   IBM_GRANITE_MODEL    — model ID, e.g. "ibm/granite-13b-instruct-v2"
 *   IBM_CLOUD_URL        — regional endpoint, e.g. "https://us-south.ml.cloud.ibm.com"
 *
 * Optional:
 *   IBM_GRANITE_MAX_NEW_TOKENS — default 2048
 *
 * Failure modes:
 *   - Missing credentials → AIProviderError(PROVIDER_UNAVAILABLE)
 *   - 429 rate limit      → AIProviderError(RATE_LIMITED, retryable=true)
 *   - 4xx other           → AIProviderError(PROVIDER_UNAVAILABLE)
 *   - JSON parse failure  → AIProviderError(INVALID_RESPONSE)
 *   - Schema failure      → propagated from parseAndValidate()
 *
 * No credentials are forwarded to the client. The Next.js server boundary
 * ensures IBM_CLOUD_API_KEY is never serialised into client bundles as long
 * as this file is not imported in "use client" scope.
 */

import type { AIProvider, AIProviderName, AIResponse, GenerateOptions } from "../types";
import { AIProviderError } from "../types";
import { parseAndValidate } from "../schemas";
import type { z } from "zod";
import { ClassifierOutputSchema } from "../schemas";
import { sleep } from "@/lib/utils/helpers";

// ─── IAM token cache (in-memory, server process lifetime) ─────────────────────

interface TokenCache {
  token: string;
  expiresAt: number; // Unix ms
}

let _tokenCache: TokenCache | null = null;

async function getIAMToken(apiKey: string): Promise<string> {
  const now = Date.now();
  // Refresh 5 minutes before expiry
  if (_tokenCache && _tokenCache.expiresAt - now > 5 * 60 * 1000) {
    return _tokenCache.token;
  }

  const body = new URLSearchParams({
    grant_type: "urn:ibm:params:oauth:grant-type:apikey",
    apikey: apiKey,
  });

  const res = await fetch("https://iam.cloud.ibm.com/identity/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new AIProviderError({
      message: `IBM IAM token request failed (${res.status}): ${detail.slice(0, 200)}`,
      code: res.status === 429 ? "RATE_LIMITED" : "PROVIDER_UNAVAILABLE",
      provider: "granite",
      retryable: res.status === 429 || res.status >= 500,
    });
  }

  const data = await res.json() as { access_token: string; expires_in: number };
  _tokenCache = {
    token: data.access_token,
    expiresAt: now + data.expires_in * 1000,
  };
  return _tokenCache.token;
}

// ─── Granite text generation ───────────────────────────────────────────────────

interface WatsonxGenerateRequest {
  model_id: string;
  project_id: string;
  input: string;
  parameters: {
    decoding_method: "greedy" | "sample";
    max_new_tokens: number;
    temperature?: number;
    stop_sequences?: string[];
  };
}

interface WatsonxGenerateResponse {
  results?: Array<{ generated_text: string; stop_reason?: string }>;
}

async function callGranite(
  systemPrompt: string,
  userMessage: string,
  opts: GenerateOptions,
  apiKey: string,
  projectId: string,
  modelId: string,
  baseUrl: string
): Promise<{ text: string; latencyMs: number }> {
  const t0 = Date.now();
  const iamToken = await getIAMToken(apiKey);

  // Format as Granite instruct prompt
  const prompt =
    `<|system|>\n${systemPrompt}\n<|user|>\n${userMessage}\n<|assistant|>\n`;

  const body: WatsonxGenerateRequest = {
    model_id: modelId,
    project_id: projectId,
    input: prompt,
    parameters: {
      decoding_method: (opts.temperature ?? 0.2) === 0 ? "greedy" : "sample",
      max_new_tokens: opts.maxTokens ?? 2048,
      temperature: opts.temperature ?? 0.2,
      stop_sequences: opts.stop,
    },
  };

  const endpoint = `${baseUrl.replace(/\/$/, "")}/ml/v1/text/generation?version=2023-05-29`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${iamToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const code: AIProviderError["code"] =
      res.status === 429 ? "RATE_LIMITED" :
      res.status === 413 ? "CONTEXT_TOO_LONG" :
      "PROVIDER_UNAVAILABLE";

    throw new AIProviderError({
      message: `IBM Granite API error (${res.status}): ${detail.slice(0, 300)}`,
      code,
      provider: "granite",
      retryable: res.status === 429 || res.status >= 500,
    });
  }

  const data = await res.json() as WatsonxGenerateResponse;
  const text = data.results?.[0]?.generated_text?.trim() ?? "";

  if (!text) {
    throw new AIProviderError({
      message: "IBM Granite returned an empty response",
      code: "INVALID_RESPONSE",
      provider: "granite",
      retryable: true,
    });
  }

  return { text, latencyMs: Date.now() - t0 };
}

// ─── GraniteProvider ──────────────────────────────────────────────────────────

export class GraniteProvider implements AIProvider {
  readonly name: AIProviderName = "granite";

  private get config() {
    return {
      apiKey:    process.env.IBM_CLOUD_API_KEY,
      projectId: process.env.IBM_PROJECT_ID,
      modelId:   process.env.IBM_GRANITE_MODEL ?? "ibm/granite-13b-instruct-v2",
      baseUrl:   process.env.IBM_CLOUD_URL ?? "https://us-south.ml.cloud.ibm.com",
    };
  }

  isAvailable(): boolean {
    const { apiKey, projectId } = this.config;
    return Boolean(apiKey && apiKey.length > 0 && projectId && projectId.length > 0);
  }

  async generate(
    systemPrompt: string,
    userMessage: string,
    opts: GenerateOptions = {}
  ): Promise<AIResponse<string>> {
    this._assertAvailable();
    const { apiKey, projectId, modelId, baseUrl } = this.config;

    const { text, latencyMs } = await callGranite(
      systemPrompt, userMessage, opts,
      apiKey!, projectId!, modelId, baseUrl
    );

    return {
      result: text,
      provider: "granite",
      isMock: false,
      rawText: text,
      latencyMs,
    };
  }

  async generate_structured<T>(
    systemPrompt: string,
    userMessage: string,
    schema: z.ZodType<T>,
    opts: GenerateOptions = {}
  ): Promise<AIResponse<T>> {
    this._assertAvailable();
    const { apiKey, projectId, modelId, baseUrl } = this.config;

    const jsonSystemPrompt =
      systemPrompt +
      "\n\nIMPORTANT: Respond ONLY with valid JSON matching the described structure. No markdown, no explanation, no code fences — just the raw JSON object.";

    const { text, latencyMs } = await callGranite(
      jsonSystemPrompt, userMessage, { ...opts, temperature: opts.temperature ?? 0.1 },
      apiKey!, projectId!, modelId, baseUrl
    );

    const parsed = parseAndValidate(text, schema, "granite");

    return {
      result: parsed,
      provider: "granite",
      isMock: false,
      rawText: text,
      latencyMs,
    };
  }

  async classify(
    input: string,
    labels: string[],
    context = "",
    opts: GenerateOptions = {}
  ): Promise<AIResponse<{ label: string; confidence: number; reasoning: string }>> {
    this._assertAvailable();

    const systemPrompt = [
      context || "You are a classification assistant.",
      `Classify the following input into exactly one of these labels: ${labels.map(l => `"${l}"`).join(", ")}.`,
      'Return JSON: { "label": "<chosen label>", "confidence": 0.0-1.0, "reasoning": "<one sentence>" }',
      "Choose only from the provided labels. Do not invent new ones.",
    ].join("\n");

    const res = await this.generate_structured(input, context || input, ClassifierOutputSchema, opts);
    // Validate that label is one of the allowed values
    if (!labels.includes(res.result.label)) {
      throw new AIProviderError({
        message: `Granite classified to unknown label "${res.result.label}". Allowed: ${labels.join(", ")}`,
        code: "SCHEMA_VALIDATION",
        provider: "granite",
        retryable: true,
      });
    }
    return { ...res, result: res.result };
  }

  async summarize<T>(
    content: string,
    schema: z.ZodType<T>,
    instruction = "Summarize the following content.",
    opts: GenerateOptions = {}
  ): Promise<AIResponse<T>> {
    const systemPrompt = `${instruction}\n\nReturn a JSON object matching the provided structure.`;
    return this.generate_structured(systemPrompt, content, schema, opts);
  }

  private _assertAvailable(): void {
    if (!this.isAvailable()) {
      throw new AIProviderError({
        message:
          "IBM Granite is not configured. Set IBM_CLOUD_API_KEY and IBM_PROJECT_ID environment variables. " +
          "To use development mock mode, set AI_MOCK_MODE=true.",
        code: "PROVIDER_UNAVAILABLE",
        provider: "granite",
        retryable: false,
      });
    }
  }
}

export const graniteProvider = new GraniteProvider();
