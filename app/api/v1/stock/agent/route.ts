/**
 * POST /api/v1/stock/agent
 * Run the Medicine Stock Agent on a natural-language query.
 * Every answer is grounded in database-computed values.
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { runStockAgent } from "@/lib/stock/agent";
import { z } from "zod";

const Schema = z.object({
  query: z.string().min(1).max(400),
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
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const response = await runStockAgent(parsed.data.query);
  return NextResponse.json(response);
}
