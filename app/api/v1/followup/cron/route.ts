import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { runFollowupAgent } from "@/lib/agents/followup-agent";

/**
 * GET /api/v1/followup/cron
 * Called by Vercel Cron (configured in vercel.json) or external scheduler.
 * Processes all pending follow-up reminders for today.
 */
export async function GET(req: NextRequest) {
  // Verify cron secret to prevent unauthorized calls
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runFollowupAgent();
    return NextResponse.json({
      success: true,
      processed: result.processed,
      failed: result.failed,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[/api/v1/followup/cron] Error:", err);
    return NextResponse.json({ error: "Follow-up agent failed" }, { status: 500 });
  }
}
