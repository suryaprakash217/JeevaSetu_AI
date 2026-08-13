/**
 * ASHA Copilot engine.
 *
 * Processes a natural-language query from an ASHA worker by:
 *  1. Detecting which tools are needed from the query intent
 *  2. Calling ONLY those tools against real DB data
 *  3. Assembling the response with every claim backed by tool output
 *
 * The LLM is only allowed to:
 *  - Describe the data returned by tools
 *  - Prioritise and summarise the results
 *  - Suggest next actions based on those results
 *
 * The LLM is NOT allowed to:
 *  - Invent patient names, counts, or medical information
 *  - Respond without calling at least one tool
 *  - Make claims about data it has not retrieved
 */
import {
  get_high_risk_patients,
  get_due_followups,
  get_missed_followups,
  get_medicine_stock,
  get_patient_history,
  get_nearby_phc,
  schedule_followup,
  request_teleconsultation,
  TOOL_DEFINITIONS,
  type ToolName,
  type ToolResult,
} from "./tools";

// ── Intent → tool mapping ────────────────────────────────────────────────────

const INTENT_PATTERNS: { patterns: RegExp[]; tools: ToolName[] }[] = [
  {
    patterns: [
      /high.?risk|serious|urgent|red|escalat|critical patient/i,
      /who.*(need|require).*attention/i,
      /which patients.*(bad|worse|severe)/i,
    ],
    tools: ["get_high_risk_patients"],
  },
  {
    patterns: [
      /follow.?up.*(today|due|visit)/i,
      /who.*(need|visit|see).*(today|follow)/i,
      /who should i visit/i,
      /visit first|priority visit/i,
      /due today|due reminder/i,
    ],
    tools: ["get_due_followups"],
  },
  {
    patterns: [
      /miss(ed|ing)|didn.t come|no.show|absent|overdue/i,
      /appointment.*(miss|skip|not)/i,
      /who did not/i,
    ],
    tools: ["get_missed_followups"],
  },
  {
    patterns: [
      /medicine|stock|inventory|drug|supply/i,
      /running low|out of|shortage|reorder/i,
    ],
    tools: ["get_medicine_stock"],
  },
  {
    patterns: [
      /teleconsult|consult|doctor|refer|referral/i,
    ],
    tools: ["get_high_risk_patients", "get_due_followups"],
  },
  {
    patterns: [
      /phc|facility|hospital|centre|nearby/i,
    ],
    tools: ["get_nearby_phc"],
  },
  {
    patterns: [
      /today|plan|schedule|what.*do|my.*day|all.*patient|overview|summary/i,
      /who first|who next|priorit/i,
    ],
    tools: ["get_high_risk_patients", "get_due_followups", "get_missed_followups", "get_medicine_stock"],
  },
];

function detectTools(query: string): ToolName[] {
  const matched = new Set<ToolName>();
  for (const intent of INTENT_PATTERNS) {
    if (intent.patterns.some((p) => p.test(query))) {
      intent.tools.forEach((t) => matched.add(t));
    }
  }
  // Default: if nothing matched, run the overview set
  if (matched.size === 0) {
    (["get_high_risk_patients", "get_due_followups", "get_missed_followups"] as ToolName[]).forEach(
      (t) => matched.add(t)
    );
  }
  return Array.from(matched);
}

// ── Response builder (no LLM — structured, grounded) ────────────────────────

function buildGroundedResponse(
  query: string,
  toolResults: Record<string, ToolResult<unknown>>
): string {
  const lines: string[] = [];

  const highRisk = toolResults["get_high_risk_patients"] as
    | ToolResult<import("./tools").HighRiskPatient[]>
    | undefined;
  const dueFollowups = toolResults["get_due_followups"] as
    | ToolResult<import("./tools").DueFollowup[]>
    | undefined;
  const missedFollowups = toolResults["get_missed_followups"] as
    | ToolResult<import("./tools").MissedFollowup[]>
    | undefined;
  const stockAlerts = toolResults["get_medicine_stock"] as
    | ToolResult<import("./tools").StockAlert[]>
    | undefined;
  const nearbyPHC = toolResults["get_nearby_phc"] as
    | ToolResult<import("./tools").NearbyPHC[]>
    | undefined;

  // ── High-risk patients
  if (highRisk) {
    if (highRisk.count === 0) {
      lines.push("✅ No high-risk patients in the last 7 days.");
    } else {
      const redCount = highRisk.data.filter((p) => p.lastSeverity === "RED").length;
      const yellowCount = highRisk.data.filter((p) => p.lastSeverity === "YELLOW").length;
      lines.push(`⚠️ **${highRisk.count} high-risk patients** — ${redCount} RED, ${yellowCount} YELLOW in the last 7 days:`);
      highRisk.data.slice(0, 5).forEach((p) => {
        const tag = p.lastSeverity === "RED" ? "🔴" : "🟡";
        const chronic = p.chronicConditions.length > 0 ? ` (${p.chronicConditions.join(", ")})` : "";
        lines.push(`  ${tag} **${p.name}** — ${p.village}${chronic}`);
      });
      if (highRisk.count > 5) lines.push(`  … and ${highRisk.count - 5} more`);
    }
    lines.push("");
  }

  // ── Due follow-ups
  if (dueFollowups) {
    if (dueFollowups.count === 0) {
      lines.push("✅ No follow-ups due today.");
    } else {
      lines.push(`📅 **${dueFollowups.count} follow-ups due today or overdue:**`);
      dueFollowups.data.slice(0, 5).forEach((f) => {
        const overdue = f.daysOverdue > 0 ? ` *(${f.daysOverdue}d overdue)*` : "";
        lines.push(`  • **${f.patientName}** — ${f.village}${overdue} via ${f.channel}`);
      });
      if (dueFollowups.count > 5) lines.push(`  … and ${dueFollowups.count - 5} more`);
    }
    lines.push("");
  }

  // ── Missed follow-ups
  if (missedFollowups) {
    if (missedFollowups.count === 0) {
      lines.push("✅ No missed follow-ups.");
    } else {
      lines.push(`❌ **${missedFollowups.count} missed follow-ups** (need rescheduling):`);
      missedFollowups.data.slice(0, 5).forEach((f) => {
        lines.push(`  • **${f.patientName}** — ${f.village} — missed ${f.missedDays}d ago`);
      });
      if (missedFollowups.count > 5) lines.push(`  … and ${missedFollowups.count - 5} more`);
    }
    lines.push("");
  }

  // ── Stock alerts
  if (stockAlerts) {
    if (stockAlerts.count === 0) {
      lines.push("✅ Medicine stock is adequate at your PHC.");
    } else {
      const outCount = stockAlerts.data.filter((s) => s.status === "OUT_OF_STOCK").length;
      const critCount = stockAlerts.data.filter((s) => s.status === "CRITICAL").length;
      lines.push(
        `💊 **${stockAlerts.count} stock alerts** — ${outCount} out of stock, ${critCount} critical:`
      );
      stockAlerts.data.slice(0, 5).forEach((s) => {
        const tag = s.status === "OUT_OF_STOCK" ? "🔴" : s.status === "CRITICAL" ? "🟠" : "🟡";
        const days = s.daysRemaining !== null ? ` (~${s.daysRemaining}d remaining)` : "";
        lines.push(`  ${tag} **${s.medicineName}** — ${s.quantity} ${s.unit}${days}`);
      });
    }
    lines.push("");
  }

  // ── Nearby PHC
  if (nearbyPHC) {
    if (nearbyPHC.count > 0) {
      lines.push(`🏥 **Nearby PHC facilities** (${nearbyPHC.data[0]?.district ?? "your district"}):`);
      nearbyPHC.data.forEach((p) => {
        const doctors = p.doctorsAvailable > 0 ? `${p.doctorsAvailable} doctor(s) available` : "no doctors available";
        const stock = p.stockAlerts > 0 ? ` · ${p.stockAlerts} stock alerts` : "";
        lines.push(`  🏥 **${p.name}** — ${doctors}${stock}${p.phone ? ` · ${p.phone}` : ""}`);
      });
      lines.push("");
    }
  }

  // ── Visit priority suggestion (when we have both high-risk + due)
  if (highRisk && dueFollowups && (highRisk.count > 0 || dueFollowups.count > 0)) {
    const redPatients = highRisk?.data.filter((p) => p.lastSeverity === "RED") ?? [];
    const overdueUrgent = dueFollowups?.data.filter((f) => f.daysOverdue > 0) ?? [];

    if (redPatients.length > 0 || overdueUrgent.length > 0) {
      lines.push("**Suggested visit order:**");
      let priority = 1;
      redPatients.slice(0, 3).forEach((p) => {
        lines.push(`  ${priority++}. 🔴 **${p.name}** (${p.village}) — RED risk, visit first`);
      });
      overdueUrgent.slice(0, 3).forEach((f) => {
        lines.push(`  ${priority++}. ⚠️ **${f.patientName}** (${f.village}) — ${f.daysOverdue}d overdue`);
      });
    }
    lines.push("");
  }

  if (lines.length === 0 || lines.every((l) => l === "")) {
    lines.push("No data found for your query. Please try asking about patients, follow-ups, or medicine stock.");
  }

  return lines.join("\n").trim();
}

// ── Main copilot function ────────────────────────────────────────────────────

export interface CopilotMessage {
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  toolResults?: Record<string, ToolResult<unknown>>;
  timestamp: string;
}

export interface CopilotResponse {
  content: string;
  toolsUsed: ToolName[];
  toolResults: Record<string, ToolResult<unknown>>;
  groundedOn: string[];   // Source descriptions — shown in UI
  timestamp: string;
}

export async function runCopilot(params: {
  query: string;
  ashaWorkerId: string;
  patientId?: string;
}): Promise<CopilotResponse> {
  const { query, ashaWorkerId, patientId } = params;

  // 1. Detect which tools to call
  const toolsToCall = detectTools(query);

  // 2. Execute tools in parallel — all data from DB
  const toolResults: Record<string, ToolResult<unknown>> = {};

  await Promise.all(
    toolsToCall.map(async (toolName) => {
      try {
        switch (toolName) {
          case "get_high_risk_patients":
            toolResults[toolName] = await get_high_risk_patients(ashaWorkerId);
            break;
          case "get_due_followups":
            toolResults[toolName] = await get_due_followups(ashaWorkerId);
            break;
          case "get_missed_followups":
            toolResults[toolName] = await get_missed_followups(ashaWorkerId);
            break;
          case "get_medicine_stock":
            toolResults[toolName] = await get_medicine_stock(ashaWorkerId);
            break;
          case "get_patient_history":
            if (patientId) {
              toolResults[toolName] = await get_patient_history(patientId);
            }
            break;
          case "get_nearby_phc":
            toolResults[toolName] = await get_nearby_phc(ashaWorkerId);
            break;
        }
      } catch (err) {
        console.error(`[copilot] tool ${toolName} failed:`, err);
      }
    })
  );

  // 3. Build grounded response from tool data only
  const content = buildGroundedResponse(query, toolResults);

  const groundedOn = Object.values(toolResults).map((r) => r.source);

  return {
    content,
    toolsUsed: toolsToCall,
    toolResults,
    groundedOn,
    timestamp: new Date().toISOString(),
  };
}

// ── Action tools (called explicitly from UI buttons) ─────────────────────────

export async function copilotScheduleFollowup(params: {
  patientId: string;
  daysFromNow: number;
  channel: "sms" | "whatsapp" | "call";
  condition?: string;
}) {
  return schedule_followup(params);
}

export async function copilotRequestTeleconsult(params: {
  patientId: string;
  triageSessionId?: string;
  notes?: string;
}) {
  return request_teleconsultation(params);
}
