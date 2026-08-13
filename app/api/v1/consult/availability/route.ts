import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/utils/audit-logger";
import { z } from "zod";

// GET — available slots, optionally filtered by doctorId or date
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const doctorId = searchParams.get("doctorId");
  const date = searchParams.get("date"); // YYYY-MM-DD

  // Build date filter (all slots for the given date, or next 7 days by default)
  let from: Date;
  let to: Date;
  if (date) {
    from = new Date(date);
    from.setHours(0, 0, 0, 0);
    to = new Date(date);
    to.setHours(23, 59, 59, 999);
  } else {
    from = new Date();
    to = new Date(from.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

  const slots = await prisma.doctorAvailabilitySlot.findMany({
    where: {
      ...(doctorId ? { doctorId } : {}),
      status: "AVAILABLE",
      startsAt: { gte: from, lte: to },
    },
    orderBy: { startsAt: "asc" },
    include: {
      doctor: {
        select: {
          id: true,
          specialization: true,
          phcId: true,
          user: { select: { name: true } },
          phc: { select: { name: true, district: true } },
        },
      },
    },
  });

  // Also return doctors with isAvailable=true (for on-demand consult display)
  const availableDoctors = await prisma.doctorProfile.findMany({
    where: { isAvailable: true },
    select: {
      id: true,
      specialization: true,
      phcId: true,
      user: { select: { name: true } },
      phc: { select: { name: true, district: true } },
    },
  });

  return NextResponse.json({ slots, availableDoctors });
}

// POST — create availability slots (doctor/admin only)
const CreateSlotSchema = z.object({
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role;
  if (role !== "DOCTOR" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSlotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }

  const doctorProfile = await prisma.doctorProfile.findUnique({
    where: { userId: session.user.id },
  });
  if (!doctorProfile) {
    return NextResponse.json({ error: "Doctor profile not found" }, { status: 404 });
  }

  const slot = await prisma.doctorAvailabilitySlot.create({
    data: { doctorId: doctorProfile.id, startsAt: new Date(parsed.data.startsAt), endsAt: new Date(parsed.data.endsAt) },
  });

  await writeAuditLog({ actorId: session.user.id, action: "AVAILABILITY_SLOT_CREATED", entityType: "DoctorAvailabilitySlot", entityId: slot.id });

  return NextResponse.json({ slot }, { status: 201 });
}
