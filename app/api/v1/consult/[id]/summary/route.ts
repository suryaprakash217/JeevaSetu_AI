import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { CLINICIAN_SUMMARY_PROMPT } from "@/lib/llm/prompt-templates";
import { callWithFallback } from "@/lib/llm/provider-registry";
import { ClinicianSummarySchema } from "@/lib/llm/schemas";
import type { ClinicianSummaryOutput } from "@/lib/llm/schemas";
import { writeAuditLog } from "@/lib/utils/audit-logger";

// Use the canonical schema type — no separate interface
export type ClinicianSummary = ClinicianSummaryOutput;

// GET /api/v1/consult/[id]/summary
// Generates (or returns cached) AI-assisted clinician pre-consultation briefing.
// The AI does NOT diagnose. The clinician is solely responsible for medical decisions.
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role;
  if (role !== "DOCTOR" && role !== "ASHA_WORKER" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden — clinicians only" }, { status: 403 });
  }

  const consultation = await prisma.consultation.findUnique({
    where: { id: params.id },
    include: {
      patient: {
        select: {
          id: true, name: true, dob: true, gender: true,
          village: true, chronicConditions: true,
        },
      },
      triageSession: {
        select: {
          severity: true, symptomsRaw: true, symptomsStructured: true,
          rationale: true, recommendations: true, escalationRequired: true,
          createdAt: true,
        },
      },
    },
  });

  if (!consultation) {
    return NextResponse.json({ error: "Consultation not found" }, { status: 404 });
  }

  // Return cached summary if already generated — re-validate on the way out
  if (consultation.aiTriageSummary) {
    try {
      const rawCached = JSON.parse(consultation.aiTriageSummary);
      const validated = ClinicianSummarySchema.safeParse(rawCached);
      if (validated.success) {
        // Always overwrite disclaimer even from cache — guarantee it can never be stale
        const cached: ClinicianSummary = {
          ...validated.data,
          disclaimer:
            "⚠️ This summary was automatically generated from patient-reported symptoms and AI triage data. " +
            "It is informational only. The clinician is solely responsible for all medical decisions, " +
            "diagnoses, and treatment plans. This summary does NOT constitute a diagnosis.",
        };
        return NextResponse.json({ summary: cached, source: "cache" });
      }
      // If cached data fails schema — fall through to regenerate
    } catch {
      // fallthrough — re-generate if cache is corrupt
    }
  }

  // Fetch previous follow-ups for context
  const previousConsults = await prisma.consultation.findMany({
    where: {
      patientId: consultation.patientId,
      id: { not: params.id },
      status: "COMPLETED",
    },
    orderBy: { endedAt: "desc" },
    take: 3,
    select: { endedAt: true, consultationNotes: true, followUpDate: true },
  });

  // Build context for LLM
  const patientAge = consultation.patient.dob
    ? `${Math.floor((Date.now() - new Date(consultation.patient.dob).getTime()) / 3.156e10)} years`
    : "Unknown";

  const context = JSON.stringify({
    patient: {
      age: patientAge,
      gender: consultation.patient.gender ?? "not recorded",
      village: consultation.patient.village,
      chronicConditions: consultation.patient.chronicConditions,
    },
    triage: consultation.triageSession
      ? {
          severity: consultation.triageSession.severity,
          symptomsRaw: consultation.triageSession.symptomsRaw,
          symptomsStructured: consultation.triageSession.symptomsStructured,
          rationale: consultation.triageSession.rationale,
          recommendations: consultation.triageSession.recommendations,
          escalationRequired: consultation.triageSession.escalationRequired,
          triageDate: consultation.triageSession.createdAt,
        }
      : null,
    previousConsultations: previousConsults.map((c) => ({
      date: c.endedAt,
      notesExcerpt: c.consultationNotes ? c.consultationNotes.slice(0, 200) : null,
      followUpScheduled: c.followUpDate,
    })),
  });

  // Generate the summary with full schema validation
  const { result: summaryRaw } = await callWithFallback((p) =>
    p.generate_structured(
      CLINICIAN_SUMMARY_PROMPT,
      context,
      ClinicianSummarySchema,
      { temperature: 0.15 }
    )
  );

  // Disclaimer is always overwritten server-side — never trust the LLM version
  const summary: ClinicianSummary = {
    ...summaryRaw,
    disclaimer:
      "⚠️ This summary was automatically generated from patient-reported symptoms and AI triage data. " +
      "It is informational only. The clinician is solely responsible for all medical decisions, " +
      "diagnoses, and treatment plans. This summary does NOT constitute a diagnosis.",
  };

  // Cache the summary on the consultation record
  await prisma.consultation.update({
    where: { id: params.id },
    data: { aiTriageSummary: JSON.stringify(summary) },
  });

  await writeAuditLog({
    actorId: session.user.id,
    action: "CONSULT_SUMMARY_GENERATED",
    entityType: "Consultation",
    entityId: params.id,
  });

  return NextResponse.json({ summary, source: "generated" });
}
