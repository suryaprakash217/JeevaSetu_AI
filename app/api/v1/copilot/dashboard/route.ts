/**
 * GET /api/v1/copilot/dashboard
 * Returns all dashboard panel data in a single request.
 * Calls all read tools in parallel to populate the ASHA Copilot dashboard.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import {
  get_high_risk_patients,
  get_due_followups,
  get_missed_followups,
  get_medicine_stock,
} from "@/lib/copilot/tools";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const workerId = session.user.id;

  // Fetch all panel data in parallel — each from a dedicated DB query tool
  const [highRisk, dueFollowups, missedFollowups, stock] = await Promise.all([
    get_high_risk_patients(workerId),
    get_due_followups(workerId),
    get_missed_followups(workerId),
    get_medicine_stock(workerId),
  ]);

  return NextResponse.json({
    highRisk,
    dueFollowups,
    missedFollowups,
    stock,
    fetchedAt: new Date().toISOString(),
  });
}
