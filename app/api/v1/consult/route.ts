import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/utils/audit-logger";
import { z } from "zod";

const PRIORITY_MAP: Record<string, "ROUTINE" | "URGENT" | "EMERGENCY"> = {
  GREEN: "ROUTINE",
  YELLOW: "URGENT",
  RED: "EMERGENCY",
};

const CreateConsultSchema = z.object({
  patientId: z.string(),
  triageSessionId: z.string().optional(),
  slotId: z.string().optional(),
  scheduledAt: z.string().datetime().optional(),
  /** Derived from triage severity if not provided */
  priority: z.enum(["ROUTINE", "URGENT", "EMERGENCY"]).optional(),
});

// POST  — schedule a new consultation
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateConsultSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  let { patientId, triageSessionId, slotId, scheduledAt, priority } = parsed.data;

  // "self" means the requesting user — look up their Patient record
  if (patientId === "self") {
    const patientRecord = await prisma.patient.findFirst({
      where: { ashaWorkerId: null, phone: null }, // fallback — look up by userId link if available
      select: { id: true },
    });
    // More reliable: find via triage session if we have one
    if (triageSessionId) {
      const ts = await prisma.triageSession.findUnique({
        where: { id: triageSessionId },
        select: { patientId: true },
      });
      if (ts?.patientId) patientId = ts.patientId;
    } else if (patientRecord) {
      patientId = patientRecord.id;
    } else {
      return NextResponse.json({ error: "Could not resolve patient record" }, { status: 422 });
    }
  }

  // Resolve priority from linked triage session if not supplied
  let resolvedPriority: "ROUTINE" | "URGENT" | "EMERGENCY" = priority ?? "ROUTINE";
  if (!priority && triageSessionId) {
    const ts = await prisma.triageSession.findUnique({
      where: { id: triageSessionId },
      select: { severity: true },
    });
    if (ts) resolvedPriority = PRIORITY_MAP[ts.severity] ?? "ROUTINE";
  }

  // Assign queue position (count of today's SCHEDULED/IN_PROGRESS consultations + 1)
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const existingCount = await prisma.consultation.count({
    where: {
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      createdAt: { gte: startOfDay },
    },
  });
  const queuePosition = existingCount + 1;

  const consultation = await prisma.consultation.create({
    data: {
      patientId,
      triageSessionId: triageSessionId ?? null,
      slotId: slotId ?? null,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      priority: resolvedPriority,
      queuePosition,
      status: "SCHEDULED",
    },
    include: {
      patient: { select: { id: true, name: true, village: true } },
      triageSession: { select: { severity: true, escalationRequired: true } },
      slot: { select: { startsAt: true, endsAt: true } },
    },
  });

  // Mark slot as booked
  if (slotId) {
    await prisma.doctorAvailabilitySlot.update({
      where: { id: slotId },
      data: { status: "BOOKED" },
    });
  }

  await writeAuditLog({
    actorId: session.user.id,
    action: "CONSULT_SCHEDULED",
    entityType: "Consultation",
    entityId: consultation.id,
    payload: { patientId, priority: resolvedPriority, queuePosition },
  });

  return NextResponse.json({ consultation }, { status: 201 });
}

// GET  — list consultations (with filtering)
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const patientId = searchParams.get("patientId");
  const doctorId = searchParams.get("doctorId");
  const status = searchParams.get("status");
  const limit = Math.min(Number(searchParams.get("limit") ?? 20), 100);

  const where: Record<string, unknown> = {};
  if (patientId) where.patientId = patientId;
  if (doctorId) where.doctorId = doctorId;
  if (status) where.status = status;

  const consultations = await prisma.consultation.findMany({
    where,
    orderBy: [{ priority: "desc" }, { scheduledAt: "asc" }],
    take: limit,
    include: {
      patient: { select: { id: true, name: true, village: true, chronicConditions: true } },
      doctor: { select: { id: true, user: { select: { name: true } }, specialization: true } },
      triageSession: { select: { severity: true, escalationRequired: true, symptomsRaw: true } },
      slot: { select: { startsAt: true, endsAt: true } },
    },
  });

  return NextResponse.json({ consultations });
}
