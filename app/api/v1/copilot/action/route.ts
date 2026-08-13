/**
 * POST /api/v1/copilot/action
 * Executes a write action (schedule follow-up, request teleconsult).
 * Only called when ASHA worker explicitly confirms an action.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import {
  copilotScheduleFollowup,
  copilotRequestTeleconsult,
} from "@/lib/copilot/engine";
import { z } from "zod";

const ActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("schedule_followup"),
    patientId: z.string(),
    daysFromNow: z.number().int().min(1).max(90),
    channel: z.enum(["sms", "whatsapp", "call"]),
    condition: z.string().optional(),
  }),
  z.object({
    type: z.literal("request_teleconsultation"),
    patientId: z.string(),
    triageSessionId: z.string().optional(),
    notes: z.string().optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid action", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.type === "schedule_followup") {
      const result = await copilotScheduleFollowup({
        patientId: parsed.data.patientId,
        daysFromNow: parsed.data.daysFromNow,
        channel: parsed.data.channel,
        condition: parsed.data.condition,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.data.type === "request_teleconsultation") {
      const result = await copilotRequestTeleconsult({
        patientId: parsed.data.patientId,
        triageSessionId: parsed.data.triageSessionId,
        notes: parsed.data.notes,
      });
      return NextResponse.json({ success: true, result });
    }
  } catch (err) {
    console.error("[/api/v1/copilot/action] Error:", err);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
