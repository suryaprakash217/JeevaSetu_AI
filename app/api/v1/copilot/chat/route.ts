/**
 * POST /api/v1/copilot/chat
 * ASHA Copilot — natural language query over structured DB tools.
 *
 * SAFETY: The engine only returns data retrieved from the database.
 * The AI is never allowed to invent patient names, counts, or medical data.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { runCopilot } from "@/lib/copilot/engine";
import { z } from "zod";

const CopilotChatSchema = z.object({
  query: z.string().min(1).max(500),
  patientId: z.string().optional(),
  locale: z.enum(["gu", "hi", "en"]).default("en"),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CopilotChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await runCopilot({
      query: parsed.data.query,
      ashaWorkerId: session.user.id,
      patientId: parsed.data.patientId,
    });

    return NextResponse.json({
      content: result.content,
      toolsUsed: result.toolsUsed,
      groundedOn: result.groundedOn,
      timestamp: result.timestamp,
      // Include raw tool result counts for UI widgets — never raw patient PII in summary
      summary: {
        highRisk: (result.toolResults["get_high_risk_patients"] as any)?.count ?? null,
        dueFollowups: (result.toolResults["get_due_followups"] as any)?.count ?? null,
        missedFollowups: (result.toolResults["get_missed_followups"] as any)?.count ?? null,
        stockAlerts: (result.toolResults["get_medicine_stock"] as any)?.count ?? null,
      },
    });
  } catch (err) {
    console.error("[/api/v1/copilot/chat] Error:", err);
    return NextResponse.json(
      { error: "Copilot query failed. Please try again." },
      { status: 500 }
    );
  }
}
