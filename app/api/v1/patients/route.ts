import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";
import { writeAuditLog } from "@/lib/utils/audit-logger";

const PatientSchema = z.object({
  name: z.string().min(1),
  nameGu: z.string().optional(),
  dob: z.string().optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  phone: z.string().optional(),
  village: z.string().min(1),
  district: z.string().optional(),
  languagePref: z.enum(["gu", "hi", "en"]).default("gu"),
  chronicConditions: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data", details: parsed.error.flatten() }, { status: 400 });
  }

  const { dob, ...rest } = parsed.data;
  const patient = await prisma.patient.create({
    data: {
      ...rest,
      dob: dob ? new Date(dob) : undefined,
      ashaWorkerId: session.user.role === "ASHA_WORKER" ? session.user.id : undefined,
    },
  });

  await writeAuditLog({
    actorId: session.user.id,
    action: "PATIENT_REGISTERED",
    entityType: "Patient",
    entityId: patient.id,
    payload: { village: patient.village },
  });

  return NextResponse.json({ patient }, { status: 201 });
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") ?? "";
  const limit = Math.min(Number(searchParams.get("limit") ?? 20), 100);

  const where =
    session.user.role === "ASHA_WORKER"
      ? { ashaWorkerId: session.user.id }
      : {};

  const patients = await prisma.patient.findMany({
    where: {
      ...where,
      ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
      isActive: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      _count: { select: { triageSessions: true, followupReminders: true } },
    },
  });

  return NextResponse.json({ patients });
}
