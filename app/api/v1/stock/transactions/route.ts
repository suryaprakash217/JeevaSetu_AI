/**
 * GET  /api/v1/stock/transactions?inventoryId=...&phcId=...&limit=50
 * POST /api/v1/stock/transactions — record a stock transaction (receipt, consumption, adjustment, transfer)
 */
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";

const TransactionSchema = z.object({
  phcId: z.string(),
  medicineName: z.string(),
  type: z.enum(["RECEIPT", "CONSUMPTION", "ADJUSTMENT", "TRANSFER_OUT", "TRANSFER_IN", "EXPIRY_WRITE_OFF"]),
  quantity: z.number().int(), // positive = in, negative = out
  notes: z.string().optional(),
  targetPhcId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const inventoryId = searchParams.get("inventoryId");
  const phcId = searchParams.get("phcId");
  const medicineName = searchParams.get("medicineName");
  const limit = Math.min(Number(searchParams.get("limit") ?? 50), 200);

  const transactions = await prisma.stockTransaction.findMany({
    where: {
      ...(inventoryId ? { inventoryId } : {}),
      ...(phcId ? { phcId } : {}),
      ...(medicineName ? { medicineName: { contains: medicineName, mode: "insensitive" } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ transactions });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || !["ASHA_WORKER", "DOCTOR", "ADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TransactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data", details: parsed.error.flatten() }, { status: 400 });
  }

  const { phcId, medicineName, type, quantity, notes, targetPhcId } = parsed.data;

  // Find the inventory record
  const inv = await prisma.inventory.findUnique({
    where: { phcId_medicineName: { phcId, medicineName } },
  });
  if (!inv) {
    return NextResponse.json({ error: "Inventory record not found" }, { status: 404 });
  }

  const quantityBefore = inv.quantity;
  const quantityAfter = Math.max(0, quantityBefore + quantity);

  // Recompute status
  const newStatus =
    quantityAfter === 0 ? "OUT_OF_STOCK"
    : quantityAfter <= inv.reorderThreshold * 0.25 ? "CRITICAL"
    : quantityAfter <= inv.reorderThreshold ? "LOW"
    : "ADEQUATE";

  // Update daily consumption estimate on CONSUMPTION transactions
  let newDailyConsumption = inv.dailyConsumption;
  if (type === "CONSUMPTION" && quantity < 0) {
    // Rolling average: blend new observation into existing estimate
    const observedDaily = Math.abs(quantity) / 1; // assuming per-day entry
    newDailyConsumption = Math.max(0.1, inv.dailyConsumption * 0.8 + observedDaily * 0.2);
  }

  // Perform in a transaction
  const [transaction] = await prisma.$transaction([
    prisma.stockTransaction.create({
      data: {
        inventoryId: inv.id,
        phcId,
        medicineName,
        type,
        quantity,
        quantityBefore,
        quantityAfter,
        notes: notes ?? null,
        performedById: session.user.id,
        targetPhcId: targetPhcId ?? null,
      },
    }),
    prisma.inventory.update({
      where: { id: inv.id },
      data: {
        quantity: quantityAfter,
        status: newStatus,
        dailyConsumption: newDailyConsumption,
        ...(type === "RECEIPT" ? { lastRestockedAt: new Date() } : {}),
      },
    }),
  ]);

  return NextResponse.json({ transaction, newQuantity: quantityAfter, newStatus }, { status: 201 });
}
