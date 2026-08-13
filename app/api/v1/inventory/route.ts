import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";

const InventoryUpdateSchema = z.object({
  phcId: z.string(),
  medicineName: z.string(),
  quantity: z.number().int().min(0),
  reorderThreshold: z.number().int().min(0).optional(),
  expiryDate: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const phcId = searchParams.get("phcId");

  const inventory = await prisma.inventory.findMany({
    where: phcId ? { phcId } : {},
    orderBy: [{ status: "asc" }, { medicineName: "asc" }],
    include: { phc: { select: { name: true, district: true } } },
  });

  return NextResponse.json({ inventory });
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user || !["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = InventoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const { phcId, medicineName, quantity, reorderThreshold, expiryDate } = parsed.data;

  // Compute status
  const threshold = reorderThreshold ?? 50;
  const status =
    quantity === 0
      ? "OUT_OF_STOCK"
      : quantity <= threshold * 0.25
      ? "CRITICAL"
      : quantity <= threshold
      ? "LOW"
      : "ADEQUATE";

  const updated = await prisma.inventory.upsert({
    where: { phcId_medicineName: { phcId, medicineName } },
    create: {
      phcId,
      medicineName,
      quantity,
      reorderThreshold: threshold,
      status,
      updatedById: session.user.id,
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
    },
    update: {
      quantity,
      status,
      updatedById: session.user.id,
      ...(reorderThreshold !== undefined ? { reorderThreshold } : {}),
      ...(expiryDate ? { expiryDate: new Date(expiryDate) } : {}),
    },
  });

  return NextResponse.json({ inventory: updated });
}
