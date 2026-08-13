import Groq from "groq-sdk";

let client: Groq | null = null;

function getClient(): Groq {
  if (!client) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY is not set");
    client = new Groq({ apiKey });
  }
  return client;
}

export async function callGroq(
  systemPrompt: string,
  userMessage: string,
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const groq = getClient();

  const completion = await groq.chat.completions.create({
    model: "llama-3.1-70b-versatile",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens ?? 2048,
  });

  return completion.choices[0]?.message?.content ?? "";
}

export async function callGroqJSON<T>(
  systemPrompt: string,
  userMessage: string,
  opts: { temperature?: number } = {}
): Promise<T> {
  const text = await callGroq(
    systemPrompt + "\n\nRespond ONLY with valid JSON. No markdown, no extra text.",
    userMessage,
    { ...opts, temperature: opts.temperature ?? 0.1 }
  );

  const cleaned = text.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  return JSON.parse(cleaned) as T;
}
