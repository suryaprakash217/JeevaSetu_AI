import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { transcribeAudio } from "@/lib/voice/stt-client";
import { auth } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio") as File | null;
    const languageCode = (formData.get("language") as string) ?? "gu-IN";

    if (!audioFile) {
      return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await transcribeAudio(buffer, {
      languageCode,
      enableDialectNormalization: true,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/v1/voice/transcribe] Error:", err);
    return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
  }
}
