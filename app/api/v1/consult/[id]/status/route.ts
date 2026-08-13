import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/utils/audit-logger";
import type { AuditAction } from "@/lib/utils/audit-logger";
import { z } from "zod";

const UpdateConsultSchema = z.object({
  status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(),
  doctorId: z.string().optional(),
  consultationNotes: z.string().max(10000).optional(),
  followUpDate: z.string().datetime().optional(),
  followUpNotes: z.string().max(2000).optional(),
});

const STATUS_TO_AUDIT: Record<string, AuditAction> = {
  IN_PROGRESS: "CONSULT_STARTED",
  COMPLETED: "CONSULT_COMPLETED",
  CANCELLED: "CONSULT_CANCELLED",
  NO_SHOW: "CONSULT_NO_SHOW",
};

// PATCH /api/v1/consult/[id]/status
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateConsultSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.consultation.findUnique({
    where: { id: params.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Consultation not found" }, { status: 404 });
  }

  const { status, doctorId, consultationNotes, followUpDate, followUpNotes } = parsed.data;

  // Build the update payload
  const updateData: Record<string, unknown> = {};
  if (status) updateData.status = status;
  if (doctorId) updateData.doctorId = doctorId;
  if (consultationNotes !== undefined) updateData.consultationNotes = consultationNotes;
  if (followUpDate !== undefined) updateData.followUpDate = new Date(followUpDate);
  if (followUpNotes !== undefined) updateData.followUpNotes = followUpNotes;

  // Set timestamps based on status transitions
  if (status === "IN_PROGRESS" && !existing.startedAt) updateData.startedAt = new Date();
  if (status === "COMPLETED" && !existing.endedAt) updateData.endedAt = new Date();

  const updated = await prisma.consultation.update({
    where: { id: params.id },
    data: updateData,
    include: {
      patient: { select: { id: true, name: true, village: true } },
      doctor: { select: { id: true, user: { select: { name: true } } } },
    },
  });

  // Create a follow-up reminder record if follow-up date was set
  if (followUpDate) {
    await prisma.followupReminder.create({
      data: {
        patientId: existing.patientId,
        dueDate: new Date(followUpDate),
        messageEn: followUpNotes ?? `Follow-up consultation scheduled after appointment on ${new Date().toLocaleDateString()}.`,
        condition: "teleconsultation-followup",
      },
    });
    await writeAuditLog({
      actorId: session.user.id,
      action: "CONSULT_FOLLOWUP_SET",
      entityType: "Consultation",
      entityId: params.id,
      payload: { followUpDate },
    });
  }

  if (consultationNotes !== undefined) {
    await writeAuditLog({
      actorId: session.user.id,
      action: "CONSULT_NOTES_SAVED",
      entityType: "Consultation",
      entityId: params.id,
    });
  }

  if (status && STATUS_TO_AUDIT[status]) {
    await writeAuditLog({
      actorId: session.user.id,
      action: STATUS_TO_AUDIT[status],
      entityType: "Consultation",
      entityId: params.id,
      payload: { status },
    });
  }

  return NextResponse.json({ consultation: updated });
}

// GET /api/v1/consult/[id]/status — retrieve a single consultation
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Determine whether the caller has clinician-level access
  // Patients can view their own consultation but do NOT receive phone numbers
  const isClinicianRole = ["DOCTOR", "ASHA_WORKER", "ADMIN"].includes(
    session.user.role
  );

  const consultation = await prisma.consultation.findUnique({
    where: { id: params.id },
    include: {
      patient: {
        select: {
          id: true, name: true, nameGu: true, dob: true, gender: true,
          village: true,
          // Phone is only returned to clinician roles — never to PATIENT role
          ...(isClinicianRole ? { phone: true } : {}),
          chronicConditions: true,
        },
      },
      doctor: {
        select: {
          id: true,
          specialization: true,
          // Doctor phone only to clinician roles
          user: { select: { name: true, ...(isClinicianRole ? { phone: true } : {}) } },
          phc: { select: { name: true } },
        },
      },
      triageSession: {
        select: {
          id: true, severity: true, symptomsRaw: true, symptomsStructured: true,
          rationale: true, recommendations: true, escalationRequired: true,
          createdAt: true,
        },
      },
      slot: { select: { startsAt: true, endsAt: true } },
      prescription: true,
    },
  });

  if (!consultation) {
    return NextResponse.json({ error: "Consultation not found" }, { status: 404 });
  }

  return NextResponse.json({ consultation });
}
