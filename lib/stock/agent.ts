/**
 * Medicine Stock Agent
 *
 * Answers natural-language queries using ONLY computed values from the database.
 * No answers are invented. Every response cites the source query that produced it.
 *
 * Supported intents:
 *   1. "Which PHCs may run out of <medicine> within <N> days?"
 *   2. "Which medicines are critically low?"
 *   3. "Which medicines are expiring soon?"
 *   4. "Where should stock be transferred?"
 *
 * The agent detects intent, calls the appropriate engine function,
 * then formats a grounded response with supporting data.
 */
import {
  computeStockAnalytics,
  getRunOutPrediction,
  getCriticalItems,
  getExpiringItems,
  getTransferSuggestions,
  getPHCComparison,
  type AnalysedItem,
  type TransferSuggestion,
  type PHCStockSummary,
} from "./engine";

// ── Intent detection ──────────────────────────────────────────────────────────

type StockIntent =
  | { type: "runout_prediction"; medicine: string; days: number }
  | { type: "critically_low" }
  | { type: "expiring_soon"; days: number }
  | { type: "transfer_suggestions" }
  | { type: "phc_comparison" }
  | { type: "overview" };

const MEDICINE_ALIASES: Record<string, string> = {
  ors: "ORS",
  "oral rehydration": "ORS",
  paracetamol: "Paracetamol",
  "iron folic": "Iron Folic Acid",
  ifa: "Iron Folic Acid",
  metformin: "Metformin",
  amoxicillin: "Amoxicillin",
  amlodipine: "Amlodipine",
  aspirin: "Aspirin",
  artesunate: "Artesunate",
  chloroquine: "Chloroquine",
  malaria: "Artesunate",
  insulin: "Insulin",
  "vitamin d": "Vitamin D",
  albendazole: "Albendazole",
  "anti-tb": "Anti-TB",
  tb: "Anti-TB",
  zinc: "Zinc",
};

function normaliseMedicine(query: string): string {
  const lower = query.toLowerCase();
  for (const [alias, canonical] of Object.entries(MEDICINE_ALIASES)) {
    if (lower.includes(alias)) return canonical;
  }
  // Extract quoted or capitalised medicine name
  const match = query.match(/["']([^"']+)["']/) ?? query.match(/\b([A-Z][a-z]+(?:\s+\d+\w*)?)/);
  return match?.[1] ?? query.trim();
}

function extractDays(query: string): number {
  const match = query.match(/(\d+)\s*(?:day|d\b)/i);
  return match ? parseInt(match[1]) : 7;
}

function detectIntent(query: string): StockIntent {
  const q = query.toLowerCase();

  if (
    q.includes("run out") || q.includes("stock out") ||
    q.includes("deplet") || q.includes("exhaust") || q.includes("last")
  ) {
    return {
      type: "runout_prediction",
      medicine: normaliseMedicine(query),
      days: extractDays(query),
    };
  }
  if (
    q.includes("critical") || q.includes("low stock") ||
    q.includes("shortage") || q.includes("inadequate") ||
    q.includes("out of stock") || q.includes("empty")
  ) {
    return { type: "critically_low" };
  }
  if (
    q.includes("expir") || q.includes("expire") ||
    q.includes("expiry") || q.includes("expired")
  ) {
    const days = q.includes("7") ? 7 : q.includes("30") ? 30 : q.includes("14") ? 14 : 30;
    return { type: "expiring_soon", days };
  }
  if (
    q.includes("transfer") || q.includes("redistribute") ||
    q.includes("move stock") || q.includes("shift") ||
    q.includes("send to") || q.includes("where should")
  ) {
    return { type: "transfer_suggestions" };
  }
  if (
    q.includes("compare") || q.includes("which phc") ||
    q.includes("all phc") || q.includes("phc comparison")
  ) {
    return { type: "phc_comparison" };
  }
  return { type: "overview" };
}

// ── Response builder ──────────────────────────────────────────────────────────

function formatRunOut(items: AnalysedItem[], medicine: string, days: number): AgentAnswer {
  if (items.length === 0) {
    return {
      answer: `No PHCs are predicted to run out of **${medicine}** within ${days} days based on current consumption rates.`,
      dataSource: `Inventory table: quantity / dailyConsumption computed for all PHCs`,
      toolCalled: "getRunOutPrediction",
      supportingData: [],
    };
  }

  const lines: string[] = [
    `**${items.length} PHC${items.length > 1 ? "s" : ""} may run out of ${medicine} within ${days} days:**`,
    "",
  ];
  for (const item of items) {
    const days = item.daysRemaining;
    const urgency = days === 0 ? "🔴 OUT NOW" : days !== null && days <= 3 ? "🔴" : "🟠";
    lines.push(
      `${urgency} **${item.phcName}** (${item.phcDistrict}) — ${item.quantity} ${item.unit} remaining, ~${days ?? 0}d at ${item.dailyConsumption} ${item.unit}/day`
    );
  }

  return {
    answer: lines.join("\n"),
    dataSource: `Inventory table: quantity=${items.map((i) => i.quantity).join(", ")} | dailyConsumption=${items.map((i) => i.dailyConsumption).join(", ")}`,
    toolCalled: "getRunOutPrediction",
    supportingData: items.map((i) => ({
      phc: i.phcName,
      medicine: i.medicineName,
      quantity: i.quantity,
      unit: i.unit,
      daysRemaining: i.daysRemaining,
      status: i.status,
    })),
  };
}

function formatCriticalItems(items: AnalysedItem[]): AgentAnswer {
  if (items.length === 0) {
    return {
      answer: "✅ No critically low medicines across all PHCs.",
      dataSource: "Inventory table: status IN (CRITICAL, OUT_OF_STOCK)",
      toolCalled: "getCriticalItems",
      supportingData: [],
    };
  }

  const out = items.filter((i) => i.status === "OUT_OF_STOCK");
  const crit = items.filter((i) => i.status === "CRITICAL");

  const lines: string[] = [];
  if (out.length > 0) {
    lines.push(`**🔴 Out of Stock (${out.length} items):**`);
    for (const i of out) {
      lines.push(`  • ${i.medicineName} at **${i.phcName}** (${i.phcDistrict})`);
    }
    lines.push("");
  }
  if (crit.length > 0) {
    lines.push(`**🟠 Critical shortage (${crit.length} items):**`);
    for (const i of crit) {
      const dr = i.daysRemaining !== null ? ` — ~${i.daysRemaining}d remaining` : "";
      lines.push(`  • ${i.medicineName} at **${i.phcName}** — ${i.quantity} ${i.unit}${dr}`);
    }
  }

  return {
    answer: lines.join("\n"),
    dataSource: "Inventory table: status IN (CRITICAL, OUT_OF_STOCK) across all PHCs",
    toolCalled: "getCriticalItems",
    supportingData: items.map((i) => ({
      phc: i.phcName,
      medicine: i.medicineName,
      quantity: i.quantity,
      unit: i.unit,
      status: i.status,
      daysRemaining: i.daysRemaining,
    })),
  };
}

function formatExpiring(items: AnalysedItem[], days: number): AgentAnswer {
  if (items.length === 0) {
    return {
      answer: `✅ No medicines expiring within ${days} days.`,
      dataSource: `Inventory table: expiryDate <= today + ${days} days`,
      toolCalled: "getExpiringItems",
      supportingData: [],
    };
  }

  const expired = items.filter((i) => i.expiryStatus === "expired");
  const expiring = items.filter((i) => i.expiryStatus !== "expired");

  const lines: string[] = [];
  if (expired.length > 0) {
    lines.push(`**🔴 Already expired (${expired.length}):**`);
    for (const i of expired) {
      lines.push(`  • ${i.medicineName} at **${i.phcName}** — expired ${Math.abs(i.daysUntilExpiry!)} days ago`);
    }
    lines.push("");
  }
  if (expiring.length > 0) {
    lines.push(`**🟡 Expiring within ${days} days (${expiring.length}):**`);
    for (const i of expiring.sort((a, b) => (a.daysUntilExpiry ?? 0) - (b.daysUntilExpiry ?? 0))) {
      lines.push(
        `  • ${i.medicineName} at **${i.phcName}** — expires in ${i.daysUntilExpiry} days (${i.quantity} ${i.unit})`
      );
    }
  }

  return {
    answer: lines.join("\n"),
    dataSource: `Inventory table: expiryDate within ${days} days`,
    toolCalled: "getExpiringItems",
    supportingData: items.map((i) => ({
      phc: i.phcName,
      medicine: i.medicineName,
      quantity: i.quantity,
      unit: i.unit,
      expiryDate: i.expiryDate,
      daysUntilExpiry: i.daysUntilExpiry,
    })),
  };
}

function formatTransfers(suggestions: TransferSuggestion[]): AgentAnswer {
  if (suggestions.length === 0) {
    return {
      answer: "No transfer opportunities identified. Either all PHCs are adequately stocked, or no PHC has surplus of the medicines that others need.",
      dataSource: "Inventory table: cross-PHC surplus vs deficit analysis",
      toolCalled: "getTransferSuggestions",
      supportingData: [],
    };
  }

  const lines = [
    `**${suggestions.length} stock transfer${suggestions.length > 1 ? "s" : ""} recommended:**`,
    "",
  ];
  for (const s of suggestions) {
    const urgency = s.urgencyDays <= 0 ? "🔴 URGENT" : s.urgencyDays <= 3 ? "🟠" : "🟡";
    lines.push(
      `${urgency} **${s.medicine}**: Transfer ${s.suggestedQuantity} units from **${s.fromPhcName}** → **${s.toPhcName}**`
    );
    lines.push(`  ↳ ${s.reason}`);
  }

  return {
    answer: lines.join("\n"),
    dataSource: "Inventory table: surplus (qty > 2× threshold) matched against deficit PHCs",
    toolCalled: "getTransferSuggestions",
    supportingData: suggestions,
  };
}

function formatOverview(analytics: Awaited<ReturnType<typeof computeStockAnalytics>>): AgentAnswer {
  const { criticalItems, expiringItems, runOutWithin7Days, phcSummaries, transferSuggestions } =
    analytics;

  const lines = [
    `**Medicine Stock Overview — ${phcSummaries.length} PHCs**`,
    "",
    `🔴 Critical / out of stock: **${criticalItems.length}** items`,
    `🟠 Run out within 7 days: **${runOutWithin7Days.length}** items`,
    `🟡 Expiring within 30 days: **${expiringItems.length}** items`,
    `↔ Transfer opportunities: **${transferSuggestions.length}**`,
    "",
  ];

  const worst = [...phcSummaries].sort((a, b) => a.stockHealthScore - b.stockHealthScore).slice(0, 3);
  if (worst.length > 0) {
    lines.push("**PHCs needing attention:**");
    for (const p of worst) {
      lines.push(
        `  • ${p.phcName} (${p.district}) — health score ${p.stockHealthScore}/100 — ${p.outOfStockItems} OOS, ${p.criticalItems} critical`
      );
    }
  }

  return {
    answer: lines.join("\n"),
    dataSource: "Inventory table: full cross-PHC analysis",
    toolCalled: "computeStockAnalytics",
    supportingData: phcSummaries.map((p) => ({
      phc: p.phcName,
      district: p.district,
      healthScore: p.stockHealthScore,
      criticalItems: p.criticalItems,
      outOfStockItems: p.outOfStockItems,
    })),
  };
}

// ── Public interface ──────────────────────────────────────────────────────────

export interface AgentAnswer {
  answer: string;
  dataSource: string;
  toolCalled: string;
  supportingData: unknown[];
}

export interface StockAgentResponse {
  query: string;
  intent: string;
  result: AgentAnswer;
  computedAt: string;
}

export async function runStockAgent(query: string): Promise<StockAgentResponse> {
  const intent = detectIntent(query);

  let result: AgentAnswer;

  switch (intent.type) {
    case "runout_prediction": {
      const items = await getRunOutPrediction(intent.medicine, intent.days);
      result = formatRunOut(items, intent.medicine, intent.days);
      break;
    }
    case "critically_low": {
      const items = await getCriticalItems();
      result = formatCriticalItems(items);
      break;
    }
    case "expiring_soon": {
      const items = await getExpiringItems(intent.days);
      result = formatExpiring(items, intent.days);
      break;
    }
    case "transfer_suggestions": {
      const suggestions = await getTransferSuggestions();
      result = formatTransfers(suggestions);
      break;
    }
    case "phc_comparison": {
      const analytics = await computeStockAnalytics();
      result = formatOverview(analytics);
      break;
    }
    default: {
      const analytics = await computeStockAnalytics();
      result = formatOverview(analytics);
    }
  }

  return {
    query,
    intent: intent.type,
    result,
    computedAt: new Date().toISOString(),
  };
}
