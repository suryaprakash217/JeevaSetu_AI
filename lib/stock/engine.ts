/**
 * Stock Analytics Engine
 *
 * All computations are derived from real database records.
 * No values are invented — every figure has a traceable DB source.
 *
 * Provides:
 *   - Days-remaining prediction (quantity ÷ daily consumption)
 *   - Expiry date countdown
 *   - Low-stock / run-out forecasting per PHC per medicine
 *   - Transfer recommendations (surplus → deficit PHCs)
 *   - PHC comparison table
 */
import { prisma } from "@/lib/db/prisma";
import { addDays, differenceInDays, isBefore } from "date-fns";

// ── Computed row returned for every inventory item ────────────────────────────

export interface AnalysedItem {
  inventoryId: string;
  phcId: string;
  phcName: string;
  phcDistrict: string;
  phcLatitude: number | null;
  phcLongitude: number | null;
  medicineName: string;
  medicineNameGu: string | null;
  unit: string;
  quantity: number;
  reorderThreshold: number;
  status: string;
  dailyConsumption: number;
  /** null means stock is adequate and will not run out in the analysis window */
  daysRemaining: number | null;
  /** ISO string or null */
  expiryDate: string | null;
  /** Positive = days until expiry, negative = already expired */
  daysUntilExpiry: number | null;
  expiryStatus: "expired" | "expiring_7d" | "expiring_30d" | "ok" | null;
  runOutDate: string | null;
  /** Surplus available for transfer to needy PHCs */
  transferableSurplus: number;
}

export interface PHCStockSummary {
  phcId: string;
  phcName: string;
  district: string;
  latitude: number | null;
  longitude: number | null;
  totalItems: number;
  adequateItems: number;
  lowItems: number;
  criticalItems: number;
  outOfStockItems: number;
  expiringItems: number;
  /** Overall health score 0–100 (higher = better stocked) */
  stockHealthScore: number;
  items: AnalysedItem[];
}

export interface TransferSuggestion {
  medicine: string;
  fromPhcId: string;
  fromPhcName: string;
  toPhcId: string;
  toPhcName: string;
  suggestedQuantity: number;
  urgencyDays: number;
  reason: string;
}

export interface StockAnalytics {
  computedAt: string;
  phcSummaries: PHCStockSummary[];
  criticalItems: AnalysedItem[];
  expiringItems: AnalysedItem[];
  runOutWithin7Days: AnalysedItem[];
  transferSuggestions: TransferSuggestion[];
  /** All items flat, all PHCs */
  allItems: AnalysedItem[];
}

// ── Core computation ──────────────────────────────────────────────────────────

function computeDaysRemaining(quantity: number, dailyConsumption: number): number | null {
  if (dailyConsumption <= 0) return null;
  if (quantity <= 0) return 0;
  return Math.floor(quantity / dailyConsumption);
}

function computeExpiryStatus(
  expiryDate: Date | null
): { daysUntilExpiry: number | null; expiryStatus: AnalysedItem["expiryStatus"] } {
  if (!expiryDate) return { daysUntilExpiry: null, expiryStatus: null };
  const today = new Date();
  const days = differenceInDays(expiryDate, today);
  let expiryStatus: AnalysedItem["expiryStatus"];
  if (days < 0) expiryStatus = "expired";
  else if (days <= 7) expiryStatus = "expiring_7d";
  else if (days <= 30) expiryStatus = "expiring_30d";
  else expiryStatus = "ok";
  return { daysUntilExpiry: days, expiryStatus };
}

function stockHealthScore(items: AnalysedItem[]): number {
  if (items.length === 0) return 100;
  let score = 0;
  for (const item of items) {
    if (item.status === "ADEQUATE") score += 100;
    else if (item.status === "LOW") score += 60;
    else if (item.status === "CRITICAL") score += 20;
    // OUT_OF_STOCK: 0
  }
  return Math.round(score / items.length);
}

// ── Main analytics function ───────────────────────────────────────────────────

export async function computeStockAnalytics(): Promise<StockAnalytics> {
  const phcs = await prisma.pHC.findMany({
    include: {
      inventory: {
        include: { transactions: { orderBy: { createdAt: "desc" }, take: 30 } },
      },
    },
    orderBy: { name: "asc" },
  });

  const allItems: AnalysedItem[] = [];
  const phcSummaries: PHCStockSummary[] = [];

  for (const phc of phcs) {
    const phcItems: AnalysedItem[] = [];

    for (const inv of phc.inventory) {
      const daysRemaining = computeDaysRemaining(inv.quantity, inv.dailyConsumption);
      const runOutDate =
        daysRemaining !== null && daysRemaining >= 0
          ? addDays(new Date(), daysRemaining).toISOString()
          : null;
      const { daysUntilExpiry, expiryStatus } = computeExpiryStatus(inv.expiryDate);

      // Transferable surplus: quantity above 2× reorder threshold
      const transferableSurplus = Math.max(0, inv.quantity - inv.reorderThreshold * 2);

      const item: AnalysedItem = {
        inventoryId: inv.id,
        phcId: phc.id,
        phcName: phc.name,
        phcDistrict: phc.district,
        phcLatitude: phc.latitude,
        phcLongitude: phc.longitude,
        medicineName: inv.medicineName,
        medicineNameGu: inv.medicineNameGu,
        unit: inv.unit,
        quantity: inv.quantity,
        reorderThreshold: inv.reorderThreshold,
        status: inv.status,
        dailyConsumption: inv.dailyConsumption,
        daysRemaining,
        expiryDate: inv.expiryDate?.toISOString() ?? null,
        daysUntilExpiry,
        expiryStatus,
        runOutDate,
        transferableSurplus,
      };
      phcItems.push(item);
    }

    allItems.push(...phcItems);

    phcSummaries.push({
      phcId: phc.id,
      phcName: phc.name,
      district: phc.district,
      latitude: phc.latitude,
      longitude: phc.longitude,
      totalItems: phcItems.length,
      adequateItems: phcItems.filter((i) => i.status === "ADEQUATE").length,
      lowItems: phcItems.filter((i) => i.status === "LOW").length,
      criticalItems: phcItems.filter((i) => i.status === "CRITICAL").length,
      outOfStockItems: phcItems.filter((i) => i.status === "OUT_OF_STOCK").length,
      expiringItems: phcItems.filter(
        (i) => i.expiryStatus === "expiring_7d" || i.expiryStatus === "expiring_30d" || i.expiryStatus === "expired"
      ).length,
      stockHealthScore: stockHealthScore(phcItems),
      items: phcItems,
    });
  }

  // ── Aggregate alerts ──────────────────────────────────────────────────────

  const criticalItems = allItems.filter(
    (i) => i.status === "CRITICAL" || i.status === "OUT_OF_STOCK"
  );

  const expiringItems = allItems.filter(
    (i) =>
      i.expiryStatus === "expired" ||
      i.expiryStatus === "expiring_7d" ||
      i.expiryStatus === "expiring_30d"
  );

  const runOutWithin7Days = allItems.filter(
    (i) => i.daysRemaining !== null && i.daysRemaining <= 7
  );

  // ── Transfer suggestions ──────────────────────────────────────────────────
  const transferSuggestions = computeTransferSuggestions(phcSummaries);

  return {
    computedAt: new Date().toISOString(),
    phcSummaries,
    criticalItems,
    expiringItems,
    runOutWithin7Days,
    transferSuggestions,
    allItems,
  };
}

function computeTransferSuggestions(summaries: PHCStockSummary[]): TransferSuggestion[] {
  const suggestions: TransferSuggestion[] = [];
  // For each critical/OOS item, find a PHC with surplus of the same medicine
  const deficitMap = new Map<string, AnalysedItem[]>();
  const surplusMap = new Map<string, AnalysedItem[]>();

  for (const phc of summaries) {
    for (const item of phc.items) {
      if (item.status === "CRITICAL" || item.status === "OUT_OF_STOCK") {
        const key = item.medicineName;
        if (!deficitMap.has(key)) deficitMap.set(key, []);
        deficitMap.get(key)!.push(item);
      }
      if (item.transferableSurplus > 0) {
        const key = item.medicineName;
        if (!surplusMap.has(key)) surplusMap.set(key, []);
        surplusMap.get(key)!.push(item);
      }
    }
  }

  for (const [medicine, deficitItems] of deficitMap.entries()) {
    const surplusItems = surplusMap.get(medicine) ?? [];
    for (const deficit of deficitItems) {
      for (const surplus of surplusItems) {
        if (surplus.phcId === deficit.phcId) continue;
        const qty = Math.min(
          surplus.transferableSurplus,
          deficit.reorderThreshold * 1.5
        );
        if (qty < 1) continue;
        suggestions.push({
          medicine,
          fromPhcId: surplus.phcId,
          fromPhcName: surplus.phcName,
          toPhcId: deficit.phcId,
          toPhcName: deficit.phcName,
          suggestedQuantity: Math.floor(qty),
          urgencyDays: deficit.daysRemaining ?? 0,
          reason: `${deficit.phcName} has ${deficit.quantity} ${deficit.unit} (${deficit.status}). ${surplus.phcName} has surplus of ${surplus.transferableSurplus} units.`,
        });
      }
    }
  }

  // Sort: most urgent first
  return suggestions.sort((a, b) => a.urgencyDays - b.urgencyDays).slice(0, 20);
}

// ── Query helpers called by the Stock Agent ───────────────────────────────────

/** PHCs that will run out of a specific medicine within N days */
export async function getRunOutPrediction(
  medicineName: string,
  withinDays: number
): Promise<AnalysedItem[]> {
  const analytics = await computeStockAnalytics();
  const lower = medicineName.toLowerCase();
  return analytics.allItems.filter(
    (i) =>
      i.medicineName.toLowerCase().includes(lower) &&
      i.daysRemaining !== null &&
      i.daysRemaining <= withinDays
  );
}

/** All critically low items across all PHCs */
export async function getCriticalItems(): Promise<AnalysedItem[]> {
  const analytics = await computeStockAnalytics();
  return analytics.criticalItems;
}

/** Items expiring within N days */
export async function getExpiringItems(withinDays: number = 30): Promise<AnalysedItem[]> {
  const analytics = await computeStockAnalytics();
  return analytics.allItems.filter(
    (i) => i.daysUntilExpiry !== null && i.daysUntilExpiry <= withinDays
  );
}

/** Transfer suggestions for items with cross-PHC surplus/deficit */
export async function getTransferSuggestions(): Promise<TransferSuggestion[]> {
  const analytics = await computeStockAnalytics();
  return analytics.transferSuggestions;
}

/** Full PHC comparison matrix */
export async function getPHCComparison(): Promise<PHCStockSummary[]> {
  const analytics = await computeStockAnalytics();
  return analytics.phcSummaries;
}
