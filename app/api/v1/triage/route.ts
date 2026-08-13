import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { runTriageAgent } from "@/lib/agents/triage-agent";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";

const TriageRequestSchema = z.object({
  symptomsRaw: z.string().min(3).max(2000),
  patientId: z.string().optional(),
  locale: z.enum(["gu", "hi", "en"]).default("gu"),
  includeTrace: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = TriageRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { symptomsRaw, patientId, locale, includeTrace } = parsed.data;

  try {
    // Run triage agent
    const result = await runTriageAgent({
      symptomsRaw,
      patientId,
      actorId: session.user.id,
      locale,
      includeTrace,
    });

    // Persist session to DB
    const saved = await prisma.triageSession.create({
      data: {
        patientId: patientId ?? null,
        createdById: session.user.id,
        symptomsRaw,
        symptomsStructured: (result.symptomsStructured as any) ?? undefined,
        severity: result.severity,
        rationale: result.rationale,
        recommendations: result.recommendations,
        disclaimer: result.disclaimer,
        escalationRequired: result.escalationRequired,
        languageUsed: locale,
        agentTrace: (result.agentTrace as any) ?? undefined,
      },
    });

    return NextResponse.json({
      sessionId: saved.id,
      severity: result.severity,
      rationale: result.rationale,
      recommendations: result.recommendations,
      disclaimer: result.disclaimer,
      escalationRequired: result.escalationRequired,
      confidence: result.confidence,
      source: result.source,
      symptomsStructured: result.symptomsStructured,
      llmProvider: result.llmProvider,
      agentTrace: result.agentTrace,
    });
  } catch (err) {
    console.error("[/api/v1/triage] Error:", err);

    // Graceful degradation: if all LLM providers failed but we can still run
    // the rule-based classifier, return a degraded result rather than a 500.
    // The response is clearly labelled source: "rule-based" so the UI can
    // show a warning banner without failing the patient entirely.
    try {
      const { classifyRiskRuleBased } = await import("@/lib/risk/classifier");
      const { TRIAGE_DISCLAIMER } = await import("@/lib/utils/i18n");
      const degraded = classifyRiskRuleBased(symptomsRaw, null, locale);
      degraded.disclaimer = TRIAGE_DISCLAIMER[locale];

      // Best-effort DB persist — don't fail if this also errors
      try {
        const saved = await prisma.triageSession.create({
          data: {
            patientId: patientId ?? null,
            createdById: session.user.id,
            symptomsRaw,
            severity: degraded.severity,
            rationale: degraded.rationale,
            recommendations: degraded.recommendations,
            disclaimer: degraded.disclaimer,
            escalationRequired: degraded.escalationRequired,
            languageUsed: locale,
          },
        });
        return NextResponse.json({
          sessionId: saved.id,
          severity: degraded.severity,
          rationale: degraded.rationale,
          recommendations: degraded.recommendations,
          disclaimer: degraded.disclaimer,
          escalationRequired: degraded.escalationRequired,
          confidence: degraded.confidence,
          source: "rule-based",
          llmProvider: null,
          agentTrace: null,
          _degraded: true,
        });
      } catch {
        // DB also failed — return unsaved degraded result
        return NextResponse.json({
          sessionId: null,
          severity: degraded.severity,
          rationale: degraded.rationale,
          recommendations: degraded.recommendations,
          disclaimer: degraded.disclaimer,
          escalationRequired: degraded.escalationRequired,
          confidence: degraded.confidence,
          source: "rule-based",
          llmProvider: null,
          agentTrace: null,
          _degraded: true,
        });
      }
    } catch {
      // Total failure — return 500 only as last resort
      return NextResponse.json(
        { error: "Triage processing failed. Please try again." },
        { status: 500 }
      );
    }
  }
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const patientId = searchParams.get("patientId");
  const limit = Math.min(Number(searchParams.get("limit") ?? 10), 50);

  const sessions = await prisma.triageSession.findMany({
    where: patientId ? { patientId } : {},
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      severity: true,
      symptomsRaw: true,
      rationale: true,
      escalationRequired: true,
      createdAt: true,
      languageUsed: true,
    },
  });

  return NextResponse.json({ sessions });
}
