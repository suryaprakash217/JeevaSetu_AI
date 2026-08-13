import { normalizeDialect } from "./dialect-normalizer";

export interface TranscribeOptions {
  languageCode?: string; // "gu-IN" | "hi-IN" | "en-IN"
  enableDialectNormalization?: boolean;
}

export interface TranscribeResult {
  transcript: string;
  confidence: number;
  languageDetected: string;
}

/**
 * Server-side STT using Google Cloud Speech-to-Text v2.
 * Called from /api/v1/voice/transcribe route.
 *
 * Falls back to Web Speech API result passed from client
 * when GOOGLE_CLOUD_STT_KEY_FILE is not configured.
 */
export async function transcribeAudio(
  audioBuffer: Buffer,
  opts: TranscribeOptions = {}
): Promise<TranscribeResult> {
  const { languageCode = "gu-IN", enableDialectNormalization = true } = opts;

  // Check if Google Cloud credentials are available
  const hasCredentials =
    process.env.GOOGLE_CLOUD_STT_KEY_FILE ||
    process.env.GOOGLE_CLOUD_STT_CREDENTIALS_JSON;

  if (hasCredentials) {
    return transcribeWithGoogleSTT(audioBuffer, languageCode, enableDialectNormalization);
  }

  // Fallback: return empty (client-side Web Speech API result used instead)
  return {
    transcript: "",
    confidence: 0,
    languageDetected: languageCode,
  };
}

async function transcribeWithGoogleSTT(
  audioBuffer: Buffer,
  languageCode: string,
  enableNormalization: boolean
): Promise<TranscribeResult> {
  // Lazy import to avoid errors when credentials are not set
  const speech = await import("@google-cloud/speech");

  const clientOpts: Record<string, unknown> = {};
  if (process.env.GOOGLE_CLOUD_STT_CREDENTIALS_JSON) {
    clientOpts.credentials = JSON.parse(process.env.GOOGLE_CLOUD_STT_CREDENTIALS_JSON);
  } else if (process.env.GOOGLE_CLOUD_STT_KEY_FILE) {
    clientOpts.keyFilename = process.env.GOOGLE_CLOUD_STT_KEY_FILE;
  }

  const client = new speech.SpeechClient(clientOpts);

  const request = {
    audio: { content: audioBuffer.toString("base64") },
    config: {
      encoding: "WEBM_OPUS" as const,
      sampleRateHertz: 48000,
      languageCode,
      alternativeLanguageCodes: ["hi-IN", "en-IN"],
      enableAutomaticPunctuation: true,
      // Phrase boost for medical + tribal vocabulary
      speechContexts: [
        {
          phrases: [
            "તાવ", "ઉલ્ટી", "ઝાડા", "ઉધરસ", "છાતી", "માથું",
            "तापडो", "तावडी", "पेट दुखे", "डोकु दुखे",
            "fever", "vomiting", "diarrhea", "headache", "chest pain",
          ],
          boost: 15,
        },
      ],
    },
  };

  const [response] = await client.recognize(request as any);
  const result = response.results?.[0];
  const alternative = result?.alternatives?.[0];

  let transcript = alternative?.transcript ?? "";
  const confidence = alternative?.confidence ?? 0;

  if (enableNormalization && transcript) {
    transcript = normalizeDialect(transcript);
  }

  return {
    transcript,
    confidence,
    languageDetected: languageCode,
  };
}
