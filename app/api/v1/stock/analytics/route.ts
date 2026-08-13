/**
 * GET /api/v1/stock/analytics
 * Full stock analytics for all PHCs.
 * Used to populate the map, comparison table, and alert panels.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { computeStockAnalytics } from "@/lib/stock/engine";

export async function GET(_req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const analytics = await computeStockAnalytics();
  return NextResponse.json(analytics);
}
