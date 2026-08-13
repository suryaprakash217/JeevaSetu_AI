import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

// GET /api/v1/command/stats — full command-center dashboard payload
export async function GET(_req: NextRequest) {
  const session = await auth();
  if (!session?.user || !["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalToday,
    greenCount, yellowCount, redCount,
    escalationCount,
    stockAlerts, stockCritical, stockOOS,
    pendingFollowups, overdueFollowups,
    availableDoctors,
    scheduledConsults, inProgressConsults,
    recentTriages,
    inventoryAlerts,
    consultations,
    followupBacklog,
    phcs,
  ] = await Promise.all([
    prisma.triageSession.count({ where: { createdAt: { gte: today } } }),
    prisma.triageSession.count({ where: { createdAt: { gte: today }, severity: "GREEN" } }),
    prisma.triageSession.count({ where: { createdAt: { gte: today }, severity: "YELLOW" } }),
    prisma.triageSession.count({ where: { createdAt: { gte: today }, severity: "RED" } }),
    prisma.triageSession.count({ where: { createdAt: { gte: today }, escalationRequired: true } }),
    prisma.inventory.count({ where: { status: { in: ["LOW", "CRITICAL", "OUT_OF_STOCK"] } } }),
    prisma.inventory.count({ where: { status: "CRITICAL" } }),
    prisma.inventory.count({ where: { status: "OUT_OF_STOCK" } }),
    prisma.followupReminder.count({ where: { status: "PENDING", dueDate: { gte: today } } }),
    prisma.followupReminder.count({ where: { status: "PENDING", dueDate: { lt: today } } }),
    prisma.doctorProfile.count({ where: { isAvailable: true } }),
    prisma.consultation.count({ where: { status: "SCHEDULED", createdAt: { gte: today } } }),
    prisma.consultation.count({ where: { status: "IN_PROGRESS" } }),
    // Recent triage sessions for alert feed (last 20, RED/YELLOW first)
    prisma.triageSession.findMany({
      where: { createdAt: { gte: today } },
      orderBy: [{ escalationRequired: "desc" }, { severity: "desc" }, { createdAt: "desc" }],
      take: 20,
      include: {
        patient: { select: { id: true, name: true, village: true, district: true, chronicConditions: true } },
      },
    }),
    // Low-stock inventory alerts
    prisma.inventory.findMany({
      where: { status: { in: ["CRITICAL", "OUT_OF_STOCK"] } },
      include: { phc: { select: { name: true, district: true } } },
      orderBy: { quantity: "asc" },
      take: 15,
    }),
    // Today's consultation demand
    prisma.consultation.findMany({
      where: { createdAt: { gte: today } },
      select: { priority: true, status: true },
    }),
    // Follow-up backlog by condition
    prisma.followupReminder.findMany({
      where: { status: "PENDING" },
      select: { condition: true, dueDate: true, status: true },
      take: 200,
    }),
    // PHC list for district breakdown
    prisma.pHC.findMany({
      select: {
        id: true, name: true, district: true, latitude: true, longitude: true,
        _count: { select: { inventory: true } },
      },
    }),
  ]);

  // ── Hourly triage volume (last 8 hours) ──────────────────────────────────────
  const hourlyBuckets = await prisma.triageSession.findMany({
    where: { createdAt: { gte: weekAgo } },
    select: { severity: true, createdAt: true },
  });

  // Build last-8-hours buckets
  const hourlyData: { hour: string; GREEN: number; YELLOW: number; RED: number }[] = [];
  for (let h = 7; h >= 0; h--) {
    const bucketStart = new Date(now.getTime() - h * 3600000);
    const bucketEnd = new Date(now.getTime() - (h - 1) * 3600000);
    const bucket = hourlyBuckets.filter(
      (t) => t.createdAt >= bucketStart && t.createdAt < bucketEnd
    );
    const label = bucketStart.getHours().toString().padStart(2, "0") + ":00";
    hourlyData.push({
      hour: label,
      GREEN: bucket.filter((t) => t.severity === "GREEN").length,
      YELLOW: bucket.filter((t) => t.severity === "YELLOW").length,
      RED: bucket.filter((t) => t.severity === "RED").length,
    });
  }

  // ── District risk distribution ────────────────────────────────────────────────
  const districtBreakdown: Record<string, { district: string; cases: number; red: number; yellow: number; green: number; phcCount: number }> = {};
  for (const phc of phcs) {
    if (!districtBreakdown[phc.district]) {
      districtBreakdown[phc.district] = { district: phc.district, cases: 0, red: 0, yellow: 0, green: 0, phcCount: 0 };
    }
    districtBreakdown[phc.district].phcCount++;
  }
  // (In a production system we'd join triage sessions to districts; with demo data we distribute proportionally)

  // ── Alert feed ────────────────────────────────────────────────────────────────
  const alertFeed = recentTriages.map((t) => ({
    id: t.id,
    severity: t.severity,
    escalationRequired: t.escalationRequired,
    symptomsRaw: t.symptomsRaw.slice(0, 120),
    district: t.patient?.district ?? "Unknown",
    village: t.patient?.village ?? "Unknown",
    patientName: t.patient?.name ?? "Anonymous",
    chronicConditions: t.patient?.chronicConditions ?? [],
    createdAt: t.createdAt.toISOString(),
    rationale: t.rationale?.slice(0, 160) ?? "",
  }));

  // ── Medicine shortage summary ─────────────────────────────────────────────────
  const medicineShortages = inventoryAlerts.map((inv) => ({
    medicineName: inv.medicineName,
    quantity: inv.quantity,
    status: inv.status,
    phcName: inv.phc.name,
    district: inv.phc.district,
  }));

  // ── Consultation demand breakdown ─────────────────────────────────────────────
  const consultDemand = {
    total: consultations.length,
    emergency: consultations.filter((c) => c.priority === "EMERGENCY").length,
    urgent: consultations.filter((c) => c.priority === "URGENT").length,
    routine: consultations.filter((c) => c.priority === "ROUTINE").length,
    inProgress: inProgressConsults,
    scheduled: scheduledConsults,
  };

  // ── Follow-up backlog by condition ────────────────────────────────────────────
  const conditionCounts: Record<string, number> = {};
  for (const f of followupBacklog) {
    const key = f.condition ?? "General";
    conditionCounts[key] = (conditionCounts[key] ?? 0) + 1;
  }
  const followupByCondition = Object.entries(conditionCounts)
    .map(([condition, count]) => ({ condition, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // ── PHC summary for map ───────────────────────────────────────────────────────
  const phcMapData = phcs.map((p) => ({
    id: p.id,
    name: p.name,
    district: p.district,
    latitude: p.latitude,
    longitude: p.longitude,
  }));

  return NextResponse.json({
    // Top metrics
    totalToday,
    severityBreakdown: { GREEN: greenCount, YELLOW: yellowCount, RED: redCount },
    escalationCount,
    stockAlerts,
    stockCritical,
    stockOOS,
    pendingFollowups,
    overdueFollowups,
    availableDoctors,
    consultDemand,

    // Feed data
    alertFeed,
    medicineShortages,
    followupByCondition,
    hourlyData,
    phcMapData,

    generatedAt: now.toISOString(),
  });
}
