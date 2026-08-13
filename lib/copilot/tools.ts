/**
 * ASHA Copilot — structured database tools.
 *
 * Every tool returns real data from the database.
 * The AI assistant MUST call these tools — it is not permitted
 * to invent patient names, counts, or medical data.
 *
 * Each result includes a `source` field so the UI can display
 * the supporting data alongside every recommendation.
 */
import { prisma } from "@/lib/db/prisma";
import { startOfDay, endOfDay, subDays } from "date-fns";

// ── Types returned by every tool ─────────────────────────────────────────────

export interface HighRiskPatient {
  id: string;
  name: string;
  village: string;
  chronicConditions: string[];
  lastSeverity: string;
  lastTriageAt: string;
  escalationRequired: boolean;
}

export interface DueFollowup {
  id: string;
  patientId: string;
  patientName: string;
  village: string;
  dueDate: string;
  channel: string;
  condition: string | null;
  daysOverdue: number;
}

export interface MissedFollowup extends DueFollowup {
  missedDays: number;
}

export interface StockAlert {
  id: string;
  medicineName: string;
  quantity: number;
  unit: string;
  status: string;
  reorderThreshold: number;
  phcName: string;
  daysRemaining: number | null;
}

export interface TeleconsultRequest {
  id: string;
  patientId: string;
  patientName: string;
  village: string;
  severity: string;
  scheduledAt: string | null;
  status: string;
  notes: string | null;
}

export interface PatientHistory {
  patient: {
    id: string;
    name: string;
    village: string;
    chronicConditions: string[];
    dob: string | null;
    gender: string | null;
  };
  recentTriages: Array<{
    id: string;
    severity: string;
    symptomsRaw: string;
    escalationRequired: boolean;
    createdAt: string;
  }>;
  followups: Array<{
    id: string;
    dueDate: string;
    status: string;
    channel: string;
    condition: string | null;
  }>;
}

export interface NearbyPHC {
  id: string;
  name: string;
  district: string;
  phone: string | null;
  stockAlerts: number;
  doctorsAvailable: number;
}

export interface ToolResult<T> {
  tool: string;
  data: T;
  count: number;
  source: string;        // Human-readable description of WHERE data came from
  fetchedAt: string;     // ISO timestamp — shown in UI as "data as of X"
}

// ── Tool: get_high_risk_patients ──────────────────────────────────────────────

export async function get_high_risk_patients(
  ashaWorkerId: string
): Promise<ToolResult<HighRiskPatient[]>> {
  const since = subDays(new Date(), 7);

  const sessions = await prisma.triageSession.findMany({
    where: {
      severity: { in: ["RED", "YELLOW"] },
      createdAt: { gte: since },
      patient: {
        ashaWorkerId,
        isActive: true,
      },
    },
    orderBy: [{ severity: "asc" }, { createdAt: "desc" }],
    take: 20,
    include: {
      patient: {
        select: {
          id: true,
          name: true,
          village: true,
          chronicConditions: true,
        },
      },
    },
  });

  // Deduplicate: keep only the most recent session per patient
  const seen = new Set<string>();
  const result: HighRiskPatient[] = [];
  for (const s of sessions) {
    if (!s.patient || seen.has(s.patient.id)) continue;
    seen.add(s.patient.id);
    result.push({
      id: s.patient.id,
      name: s.patient.name,
      village: s.patient.village,
      chronicConditions: s.patient.chronicConditions,
      lastSeverity: s.severity,
      lastTriageAt: s.createdAt.toISOString(),
      escalationRequired: s.escalationRequired,
    });
  }

  return {
    tool: "get_high_risk_patients",
    data: result,
    count: result.length,
    source: "TriageSession table — RED and YELLOW severity in the last 7 days",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: get_due_followups ───────────────────────────────────────────────────

export async function get_due_followups(
  ashaWorkerId: string
): Promise<ToolResult<DueFollowup[]>> {
  const today = new Date();
  const reminders = await prisma.followupReminder.findMany({
    where: {
      status: "PENDING",
      dueDate: { lte: endOfDay(today) },
      patient: { ashaWorkerId, isActive: true },
    },
    orderBy: { dueDate: "asc" },
    take: 30,
    include: {
      patient: { select: { id: true, name: true, village: true } },
    },
  });

  const result: DueFollowup[] = reminders.map((r) => {
    const due = new Date(r.dueDate);
    const daysOverdue = Math.max(
      0,
      Math.floor((today.getTime() - due.getTime()) / 86_400_000)
    );
    return {
      id: r.id,
      patientId: r.patient.id,
      patientName: r.patient.name,
      village: r.patient.village,
      dueDate: r.dueDate.toISOString(),
      channel: r.channel,
      condition: r.condition,
      daysOverdue,
    };
  });

  return {
    tool: "get_due_followups",
    data: result,
    count: result.length,
    source: "FollowupReminder table — PENDING reminders with dueDate ≤ today",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: get_missed_followups ────────────────────────────────────────────────

export async function get_missed_followups(
  ashaWorkerId: string
): Promise<ToolResult<MissedFollowup[]>> {
  const cutoff = subDays(new Date(), 1); // due more than 1 day ago

  const reminders = await prisma.followupReminder.findMany({
    where: {
      status: "PENDING",
      dueDate: { lt: startOfDay(cutoff) },
      patient: { ashaWorkerId, isActive: true },
    },
    orderBy: { dueDate: "asc" },
    take: 30,
    include: {
      patient: { select: { id: true, name: true, village: true } },
    },
  });

  const now = new Date();
  const result: MissedFollowup[] = reminders.map((r) => {
    const missedDays = Math.floor(
      (now.getTime() - new Date(r.dueDate).getTime()) / 86_400_000
    );
    return {
      id: r.id,
      patientId: r.patient.id,
      patientName: r.patient.name,
      village: r.patient.village,
      dueDate: r.dueDate.toISOString(),
      channel: r.channel,
      condition: r.condition,
      daysOverdue: missedDays,
      missedDays,
    };
  });

  return {
    tool: "get_missed_followups",
    data: result,
    count: result.length,
    source:
      "FollowupReminder table — PENDING reminders with dueDate > 1 day ago",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: get_medicine_stock ──────────────────────────────────────────────────

export async function get_medicine_stock(
  ashaWorkerId: string
): Promise<ToolResult<StockAlert[]>> {
  // Find the ASHA worker's PHC
  const worker = await prisma.aSHAWorker.findUnique({
    where: { userId: ashaWorkerId },
    select: { phcId: true },
  });

  const where = worker?.phcId
    ? { phcId: worker.phcId, status: { in: ["LOW", "CRITICAL", "OUT_OF_STOCK"] as const } }
    : { status: { in: ["LOW", "CRITICAL", "OUT_OF_STOCK"] as const } };

  const items = await prisma.inventory.findMany({
    where,
    orderBy: [{ status: "asc" }, { medicineName: "asc" }],
    include: { phc: { select: { name: true } } },
  });

  const result: StockAlert[] = items.map((i) => ({
    id: i.id,
    medicineName: i.medicineName,
    quantity: i.quantity,
    unit: i.unit,
    status: i.status,
    reorderThreshold: i.reorderThreshold,
    phcName: i.phc?.name ?? "Unknown PHC",
    daysRemaining: i.quantity > 0 ? Math.floor(i.quantity / 5) : 0,
  }));

  return {
    tool: "get_medicine_stock",
    data: result,
    count: result.length,
    source: "Inventory table — LOW, CRITICAL, OUT_OF_STOCK items at your PHC",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: get_patient_history ─────────────────────────────────────────────────

export async function get_patient_history(
  patientId: string
): Promise<ToolResult<PatientHistory | null>> {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      triageSessions: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          severity: true,
          symptomsRaw: true,
          escalationRequired: true,
          createdAt: true,
        },
      },
      followupReminders: {
        orderBy: { dueDate: "desc" },
        take: 5,
        select: {
          id: true,
          dueDate: true,
          status: true,
          channel: true,
          condition: true,
        },
      },
    },
  });

  if (!patient) {
    return {
      tool: "get_patient_history",
      data: null,
      count: 0,
      source: "Patient table — patient not found",
      fetchedAt: new Date().toISOString(),
    };
  }

  return {
    tool: "get_patient_history",
    data: {
      patient: {
        id: patient.id,
        name: patient.name,
        village: patient.village,
        chronicConditions: patient.chronicConditions,
        dob: patient.dob?.toISOString() ?? null,
        gender: patient.gender,
      },
      recentTriages: patient.triageSessions.map((t) => ({
        id: t.id,
        severity: t.severity,
        symptomsRaw: t.symptomsRaw,
        escalationRequired: t.escalationRequired,
        createdAt: t.createdAt.toISOString(),
      })),
      followups: patient.followupReminders.map((f) => ({
        id: f.id,
        dueDate: f.dueDate.toISOString(),
        status: f.status,
        channel: f.channel,
        condition: f.condition,
      })),
    },
    count: 1,
    source: "Patient + TriageSession + FollowupReminder tables",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: get_nearby_phc ──────────────────────────────────────────────────────

export async function get_nearby_phc(
  ashaWorkerId: string
): Promise<ToolResult<NearbyPHC[]>> {
  const worker = await prisma.aSHAWorker.findUnique({
    where: { userId: ashaWorkerId },
    select: { district: true, phcId: true },
  });

  const phcs = await prisma.pHC.findMany({
    where: worker?.district ? { district: worker.district } : {},
    take: 5,
    include: {
      inventory: {
        where: { status: { in: ["CRITICAL", "OUT_OF_STOCK"] } },
        select: { id: true },
      },
      doctors: {
        where: { isAvailable: true },
        select: { id: true },
      },
    },
  });

  return {
    tool: "get_nearby_phc",
    data: phcs.map((p) => ({
      id: p.id,
      name: p.name,
      district: p.district,
      phone: p.phone,
      stockAlerts: p.inventory.length,
      doctorsAvailable: p.doctors.length,
    })),
    count: phcs.length,
    source: "PHC table — facilities in your district",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: schedule_followup ───────────────────────────────────────────────────

export async function schedule_followup(params: {
  patientId: string;
  daysFromNow: number;
  channel: "sms" | "whatsapp" | "call";
  condition?: string;
}): Promise<ToolResult<{ followupId: string; dueDate: string }>> {
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + params.daysFromNow);

  const reminder = await prisma.followupReminder.create({
    data: {
      patientId: params.patientId,
      dueDate,
      channel: params.channel,
      condition: params.condition ?? null,
      status: "PENDING",
    },
  });

  return {
    tool: "schedule_followup",
    data: { followupId: reminder.id, dueDate: reminder.dueDate.toISOString() },
    count: 1,
    source: "FollowupReminder table — new record created",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool: request_teleconsultation ────────────────────────────────────────────

export async function request_teleconsultation(params: {
  patientId: string;
  triageSessionId?: string;
  notes?: string;
}): Promise<ToolResult<{ consultationId: string }>> {
  const consultation = await prisma.consultation.create({
    data: {
      patientId: params.patientId,
      triageSessionId: params.triageSessionId ?? null,
      status: "SCHEDULED",
      notes: params.notes ?? null,
    },
  });

  return {
    tool: "request_teleconsultation",
    data: { consultationId: consultation.id },
    count: 1,
    source: "Consultation table — new record created",
    fetchedAt: new Date().toISOString(),
  };
}

// ── Tool registry — used by the copilot engine ────────────────────────────────

export const TOOL_DEFINITIONS = [
  {
    name: "get_high_risk_patients",
    description:
      "Returns patients with RED or YELLOW triage in the last 7 days assigned to this ASHA worker. Use for: 'high risk patients', 'who needs urgent attention', 'which patients are serious'.",
  },
  {
    name: "get_due_followups",
    description:
      "Returns follow-up reminders due today or overdue, for patients assigned to this ASHA worker. Use for: 'who needs follow-up today', 'follow-ups due', 'who should I visit'.",
  },
  {
    name: "get_missed_followups",
    description:
      "Returns follow-up reminders that were missed (PENDING and more than 1 day past due). Use for: 'missed appointments', 'patients who did not come', 'overdue visits'.",
  },
  {
    name: "get_medicine_stock",
    description:
      "Returns LOW, CRITICAL, and OUT_OF_STOCK medicines at the ASHA worker's PHC. Use for: 'medicine stock', 'which medicines are low', 'stock alerts'.",
  },
  {
    name: "get_patient_history",
    description:
      "Returns the full history of a specific patient (triage sessions, follow-ups, chronic conditions). Requires patientId.",
  },
  {
    name: "get_nearby_phc",
    description:
      "Returns nearby PHC facilities in the worker's district with doctor availability and stock alert counts.",
  },
  {
    name: "schedule_followup",
    description:
      "Schedules a new follow-up reminder for a patient. Requires: patientId, daysFromNow, channel (sms|whatsapp|call).",
  },
  {
    name: "request_teleconsultation",
    description:
      "Creates a teleconsultation request for a patient. Requires: patientId.",
  },
] as const;

export type ToolName = (typeof TOOL_DEFINITIONS)[number]["name"];
