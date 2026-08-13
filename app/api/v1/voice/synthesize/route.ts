import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { synthesizeSpeech } from "@/lib/voice/tts-client";
import { auth } from "@/lib/auth";
import { z } from "zod";

const SynthesizeSchema = z.object({
  text: z.string().min(1).max(500),
  language: z.enum(["gu", "hi", "en"]).default("gu"),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = SynthesizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const audioBuffer = await synthesizeSpeech(parsed.data.text, {
    languageCode: parsed.data.language,
  });

  if (!audioBuffer) {
    return NextResponse.json({ error: "TTS not available" }, { status: 503 });
  }

  return new NextResponse(audioBuffer, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": audioBuffer.length.toString(),
    },
  });
}
