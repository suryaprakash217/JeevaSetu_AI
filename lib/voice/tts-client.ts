export interface SynthesizeOptions {
  languageCode?: "gu" | "hi" | "en";
  voiceId?: string;
}

/**
 * Text-to-speech via ElevenLabs multilingual v2.
 * Returns an audio buffer (MP3) for streaming to client.
 */
export async function synthesizeSpeech(
  text: string,
  opts: SynthesizeOptions = {}
): Promise<Buffer | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.warn("[TTS] ELEVENLABS_API_KEY not set — TTS disabled");
    return null;
  }

  const voiceId =
    opts.voiceId ??
    (opts.languageCode === "gu"
      ? process.env.ELEVENLABS_VOICE_ID_GU
      : opts.languageCode === "hi"
      ? process.env.ELEVENLABS_VOICE_ID_HI
      : null) ??
    "21m00Tcm4TlvDq8ikWAM"; // Rachel — ElevenLabs default multilingual

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.2,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!response.ok) {
    console.error("[TTS] ElevenLabs error:", response.status, await response.text());
    return null;
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
