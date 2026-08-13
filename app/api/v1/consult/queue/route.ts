import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

// GET /api/v1/consult/queue — today's active consultation queue
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId");
  const dateStr = searchParams.get("date");

  const targetDate = dateStr ? new Date(dateStr) : new Date();
  const startOfDay = new Date(targetDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(targetDate);
  endOfDay.setHours(23, 59, 59, 999);

  const queue = await prisma.consultation.findMany({
    where: {
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      createdAt: { gte: startOfDay, lte: endOfDay },
      ...(doctorId ? { doctorId } : {}),
    },
    orderBy: [
      // EMERGENCY first, then URGENT, then ROUTINE
      { priority: "desc" },
      { queuePosition: "asc" },
      { scheduledAt: "asc" },
    ],
    include: {
      patient: {
        select: {
          id: true, name: true, nameGu: true, village: true,
          chronicConditions: true, dob: true, gender: true,
        },
      },
      doctor: { select: { id: true, user: { select: { name: true } } } },
      triageSession: {
        select: {
          severity: true, escalationRequired: true, symptomsRaw: true, rationale: true,
        },
      },
      slot: { select: { startsAt: true, endsAt: true } },
    },
  });

  // Queue stats
  const stats = {
    total: queue.length,
    emergency: queue.filter((c) => c.priority === "EMERGENCY").length,
    urgent: queue.filter((c) => c.priority === "URGENT").length,
    routine: queue.filter((c) => c.priority === "ROUTINE").length,
    inProgress: queue.filter((c) => c.status === "IN_PROGRESS").length,
  };

  return NextResponse.json({ queue, stats, date: targetDate.toISOString().split("T")[0] });
}
