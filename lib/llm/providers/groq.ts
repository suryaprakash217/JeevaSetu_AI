/**
 * Groq provider wrapper — implements AIProvider over the existing groq-client.
 * Used as last-resort fallback.
 */

import type { AIProvider, AIProviderName, AIResponse, GenerateOptions } from "../types";
import { AIProviderError } from "../types";
import { parseAndValidate, ClassifierOutputSchema } from "../schemas";
import { callGroq } from "../groq-client";
import type { z } from "zod";

export class GroqProvider implements AIProvider {
  readonly name: AIProviderName = "groq";

  isAvailable(): boolean {
    return Boolean(process.env.GROQ_API_KEY);
  }

  async generate(
    systemPrompt: string,
    userMessage: string,
    opts: GenerateOptions = {}
  ): Promise<AIResponse<string>> {
    this._assertAvailable();
    const t0 = Date.now();
    try {
      const text = await callGroq(systemPrompt, userMessage, opts);
      return { result: text, provider: "groq", isMock: false, rawText: text, latencyMs: Date.now() - t0 };
    } catch (err) {
      throw new AIProviderError({ message: `Groq generate failed: ${String(err)}`, code: "PROVIDER_UNAVAILABLE", provider: "groq", retryable: false, cause: err });
    }
  }

  async generate_structured<T>(
    systemPrompt: string,
    userMessage: string,
    schema: z.ZodType<T>,
    opts: GenerateOptions = {}
  ): Promise<AIResponse<T>> {
    this._assertAvailable();
    const t0 = Date.now();
    const augmented = systemPrompt + "\n\nRespond ONLY with valid JSON. No markdown, no extra text.";
    let rawText: string;
    try {
      rawText = await callGroq(augmented, userMessage, { ...opts, temperature: opts.temperature ?? 0.1 });
    } catch (err) {
      throw new AIProviderError({ message: `Groq generate_structured failed: ${String(err)}`, code: "PROVIDER_UNAVAILABLE", provider: "groq", retryable: false, cause: err });
    }
    const parsed = parseAndValidate(rawText, schema, "groq");
    return { result: parsed, provider: "groq", isMock: false, rawText, latencyMs: Date.now() - t0 };
  }

  async classify(
    input: string,
    labels: string[],
    context = "",
    opts: GenerateOptions = {}
  ): Promise<AIResponse<{ label: string; confidence: number; reasoning: string }>> {
    const systemPrompt = `${context || "Classify the input."}\nLabels: ${labels.join(", ")}.\nReturn JSON: { "label": "...", "confidence": 0.0-1.0, "reasoning": "..." }`;
    const res = await this.generate_structured(systemPrompt, input, ClassifierOutputSchema, opts);
    if (!labels.includes(res.result.label)) {
      throw new AIProviderError({ message: `Groq invalid label "${res.result.label}"`, code: "SCHEMA_VALIDATION", provider: "groq", retryable: false });
    }
    return res;
  }

  async summarize<T>(content: string, schema: z.ZodType<T>, instruction = "", opts: GenerateOptions = {}): Promise<AIResponse<T>> {
    return this.generate_structured(instruction || "Summarize.", content, schema, opts);
  }

  private _assertAvailable(): void {
    if (!this.isAvailable()) throw new AIProviderError({ message: "GROQ_API_KEY is not set", code: "PROVIDER_UNAVAILABLE", provider: "groq", retryable: false });
  }
}

export const groqProvider = new GroqProvider();
