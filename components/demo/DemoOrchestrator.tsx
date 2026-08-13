"use client";

/**
 * DemoOrchestrator — JeevaSetu AI Hackathon Demo
 *
 * A fully deterministic, 3-minute guided demo that requires no API calls.
 * All data comes from lib/demo/fixture.ts.
 *
 * Architecture:
 *   - DemoPhase state machine drives all UI transitions
 *   - AgentTimeline renders live agent activity as each step fires
 *   - Each phase uses pre-built UI from TriageCard and DisclaimerBanner
 *   - All timing is configurable via DEMO_AGENT_STEPS[].durationMs
 */

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store/app-store";
import { TriageCard } from "@/components/patient/TriageCard";
import {
  DEMO_PATIENT,
  DEMO_TRANSCRIPT_GU,
  DEMO_TRANSCRIPT_EN,
  DEMO_TRIAGE_RESULT,
  DEMO_CLINICIAN_SUMMARY,
  DEMO_CONSULTATION,
  DEMO_FOLLOWUP,
  DEMO_AGENT_STEPS,
  type DemoAgentStep,
} from "@/lib/demo/fixture";
import {
  Play, RotateCcw, CheckCircle2, Loader2,
  Mic, Brain, ShieldAlert, Zap, GitMerge, Video,
  Bell, Calendar, MapPin, User, ChevronDown, ChevronUp,
  Cpu, ArrowRight, Activity,
} from "lucide-react";
import { cn } from "@/lib/utils/helpers";

// ─── Phase machine ────────────────────────────────────────────────────────────

type DemoPhase =
  | "idle"           // Start Demo button visible
  | "intro"          // Patient context card
  | "voice"          // Typing out Gujarati transcript
  | "agents"         // Agent timeline running
  | "triage_result"  // TriageCard shown
  | "clinician"      // AI clinician brief
  | "booking"        // Consultation confirmed
  | "followup"       // Follow-up created
  | "complete";      // All done — reset available

type AgentStatus = "pending" | "running" | "done" | "failed";

interface AgentState {
  id: string;
  status: AgentStatus;
  output?: string;
}

// ─── Agent icons ──────────────────────────────────────────────────────────────

const AGENT_ICON: Record<string, typeof Mic> = {
  voice:        Mic,
  extract:      Brain,
  rules:        ShieldAlert,
  llm:          Cpu,
  merge:        GitMerge,
  teleconsult:  Video,
  asha:         Bell,
  followup:     Calendar,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PhaseLabel({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="h-px flex-1 bg-blue-200" />
      <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider px-2">{label}</span>
      <div className="h-px flex-1 bg-blue-200" />
    </div>
  );
}

function AgentRow({ step, state }: { step: DemoAgentStep; state: AgentState }) {
  const Icon = AGENT_ICON[step.id] ?? Zap;

  return (
    <div
      className={cn(
        "flex items-start gap-3 px-4 py-3 rounded-xl border transition-all duration-300",
        state.status === "done"    && "bg-green-50 border-green-200",
        state.status === "running" && "bg-blue-50 border-blue-300 shadow-sm",
        state.status === "pending" && "bg-gray-50 border-gray-200 opacity-50",
        state.status === "failed"  && "bg-red-50 border-red-200",
      )}
    >
      {/* Icon */}
      <div
        className={cn(
          "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
          state.status === "done"    && "bg-green-500 text-white",
          state.status === "running" && "bg-blue-600 text-white",
          state.status === "pending" && "bg-gray-300 text-white",
          state.status === "failed"  && "bg-red-500 text-white",
        )}
      >
        {state.status === "running" ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : state.status === "done" ? (
          <CheckCircle2 className="w-4 h-4" />
        ) : (
          <Icon className="w-4 h-4" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn(
            "text-xs font-bold uppercase tracking-wider",
            state.status === "done"    && "text-green-700",
            state.status === "running" && "text-blue-700",
            state.status === "pending" && "text-gray-400",
          )}>
            {step.agent}
          </span>
          {state.status === "done" && (
            <span className="text-xs text-green-600 font-medium">✓</span>
          )}
          {state.status === "running" && (
            <span className="text-xs text-blue-500 font-medium animate-pulse">running…</span>
          )}
        </div>
        <p className={cn(
          "text-sm font-medium mt-0.5",
          state.status === "pending" ? "text-gray-400" : "text-gray-800"
        )}>
          {step.action}
        </p>
        <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{step.description}</p>
        {state.status === "done" && state.output && (
          <p className="text-xs text-green-700 mt-1 font-medium bg-green-100 rounded px-2 py-0.5 inline-block">
            → {state.output}
          </p>
        )}
      </div>

      {/* Emoji */}
      <span className="flex-shrink-0 text-lg leading-none mt-0.5">{step.emoji}</span>
    </div>
  );
}

function PatientContextCard() {
  return (
    <div className="bg-gradient-to-br from-orange-50 to-amber-50 border border-amber-200 rounded-2xl p-5 space-y-4">
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
          <User className="w-7 h-7 text-amber-700" />
        </div>
        <div>
          <h3 className="font-bold text-gray-900 text-lg">{DEMO_PATIENT.name}</h3>
          <p className="text-sm text-amber-700 font-medium">{DEMO_PATIENT.nameGu}</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-sm text-gray-600">
            <span className="flex items-center gap-1"><User className="w-3.5 h-3.5" />{DEMO_PATIENT.age} · {DEMO_PATIENT.gender}</span>
            <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{DEMO_PATIENT.village}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {DEMO_PATIENT.chronic.map((c) => (
              <span key={c} className="text-xs bg-purple-100 text-purple-700 border border-purple-200 rounded-full px-2.5 py-0.5 font-medium">{c}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Story */}
      <div className="bg-white/70 rounded-xl px-4 py-3 border border-amber-100">
        <p className="text-sm text-gray-700 leading-relaxed italic">
          "Ramila Ben lives 80 km from the nearest specialist. Her ASHA worker Savita Rathod is visiting her today
          with a smartphone. Ramila Ben cannot read or write — she will speak her symptoms in Gujarati."
        </p>
      </div>

      <div className="flex items-center gap-2 text-xs text-gray-500">
        <Activity className="w-3.5 h-3.5 text-amber-500" />
        <span>Demo patient · Fictional data · Dang district, Gujarat</span>
      </div>
    </div>
  );
}

function VoiceTranscriptCard({ gujaratiText, englishVisible }: { gujaratiText: string; englishVisible: boolean }) {
  return (
    <div className="space-y-3">
      <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center">
            <Mic className="w-4 h-4 text-red-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Voice Input — Gujarati</p>
            <p className="text-xs text-gray-400">Web Speech API · gu-IN</p>
          </div>
          <div className="ml-auto flex items-center gap-1 text-xs text-red-600 font-medium">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            Listening
          </div>
        </div>

        {/* Gujarati text being typed */}
        <div className="bg-blue-50 rounded-xl px-4 py-3 min-h-[64px]">
          <p className="text-base text-gray-800 leading-relaxed font-medium">
            {gujaratiText}
            {gujaratiText.length < DEMO_TRANSCRIPT_GU.length && (
              <span className="inline-block w-0.5 h-5 bg-blue-500 ml-0.5 animate-pulse align-middle" />
            )}
          </p>
        </div>

        {/* English translation — appears after transcript complete */}
        {englishVisible && (
          <div className="border-t border-blue-100 pt-3">
            <p className="text-xs text-gray-400 mb-1">English translation</p>
            <p className="text-sm text-gray-600 italic leading-relaxed">"{DEMO_TRANSCRIPT_EN}"</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ConsultationConfirmed() {
  return (
    <div className="space-y-4">
      <div className="text-center py-4">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-3">
          <CheckCircle2 className="w-8 h-8 text-green-600" />
        </div>
        <h3 className="text-xl font-bold text-gray-900">Appointment Confirmed</h3>
        <p className="text-sm text-gray-500 mt-1">Emergency teleconsultation booked</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100">
        {[
          ["Doctor",         DEMO_CONSULTATION.doctor],
          ["Specialization", DEMO_CONSULTATION.specialization],
          ["PHC",            DEMO_CONSULTATION.phc],
          ["Queue Position", `#${DEMO_CONSULTATION.queuePosition}`],
          ["ETA",            "~15 minutes"],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between px-4 py-2.5 text-sm">
            <span className="text-gray-500">{label}</span>
            <span className="font-medium text-gray-900">{value}</span>
          </div>
        ))}
        <div className="flex justify-between px-4 py-2.5 text-sm">
          <span className="text-gray-500">Priority</span>
          <span className="font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-full text-xs">🔴 EMERGENCY</span>
        </div>
      </div>

      {/* Priority derivation chain */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Why EMERGENCY priority</p>
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="bg-blue-900 text-blue-100 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
            <Cpu className="w-3 h-3" /> IBM Granite
          </span>
          <ArrowRight className="w-3 h-3 text-slate-400" />
          <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded-full font-semibold">Triage: RED</span>
          <ArrowRight className="w-3 h-3 text-slate-400" />
          <span className="bg-red-700 text-white px-2 py-0.5 rounded-full font-semibold">Priority: EMERGENCY</span>
        </div>
      </div>
    </div>
  );
}

function FollowUpCreated() {
  const dueDate = new Date(DEMO_FOLLOWUP.dueDate);
  return (
    <div className="space-y-3">
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-blue-800 font-semibold">
          <Calendar className="w-5 h-5" />
          Follow-up Reminder Created
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <span className="text-gray-500">Date</span>
          <span className="font-medium text-gray-900">{dueDate.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</span>
          <span className="text-gray-500">Channel</span>
          <span className="font-medium text-gray-900">WhatsApp</span>
          <span className="text-gray-500">Language</span>
          <span className="font-medium text-gray-900">Gujarati</span>
          <span className="text-gray-500">To</span>
          <span className="font-medium text-gray-900">{DEMO_PATIENT.name}</span>
        </div>

        {/* Gujarati message preview */}
        <div className="bg-white rounded-xl border border-blue-100 px-4 py-3">
          <p className="text-xs text-gray-400 mb-1">Message preview (Gujarati)</p>
          <p className="text-sm text-gray-700 leading-relaxed">{DEMO_FOLLOWUP.messageGu}</p>
        </div>
      </div>
    </div>
  );
}

function ClinicianSummaryPanel({ visible }: { visible: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const s = DEMO_CLINICIAN_SUMMARY;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center">
            <Brain className="w-4 h-4 text-blue-700" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">AI Pre-Consultation Briefing</p>
            <p className="text-xs text-gray-400">IBM Granite · for Dr. Mehul Patel</p>
          </div>
        </div>
        {visible && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-blue-600 font-medium flex items-center gap-1 hover:underline"
          >
            {expanded ? "Hide" : "Show details"}
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {!visible && (
        <div className="px-5 py-4 flex items-center gap-2 text-gray-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Generating AI briefing…
        </div>
      )}

      {visible && (
        <div className="p-5 space-y-4">
          {/* Disclaimer — always first */}
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800 text-xs leading-relaxed">
            <span className="text-sm mt-0.5">⚠️</span>
            {s.disclaimer}
          </div>

          {/* Always visible: snapshot + risk */}
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Patient</p>
              <p className="text-gray-800">{s.patientSnapshot.age} · {s.patientSnapshot.gender}</p>
              <p className="text-gray-600 text-xs">{s.patientSnapshot.village}</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {s.patientSnapshot.chronicConditions.map((c) => (
                  <span key={c} className="text-xs bg-purple-50 text-purple-700 rounded-full px-2 py-0.5">{c}</span>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Reported Symptoms</p>
              <p className="text-gray-800">{s.reportedSymptoms.primary.join(", ")}</p>
              <p className="text-gray-600 text-xs">{s.reportedSymptoms.duration} · {s.reportedSymptoms.patientReportedSeverity}</p>
            </div>
          </div>

          {/* Risk indicators — always visible */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Risk Indicators</p>
            <ul className="space-y-1.5">
              {s.riskIndicators.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-400 mt-2 flex-shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </div>

          {/* Expandable: questions for clinician */}
          {expanded && (
            <>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">AI Triage Summary</p>
                <p className="text-sm text-gray-700 leading-relaxed italic">"{s.triageSummary}"</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Questions for Clinician</p>
                <ol className="space-y-2">
                  {s.questionsForClinician.map((q, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-800">
                      <span className="flex-shrink-0 w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold mt-0.5">
                        {i + 1}
                      </span>
                      {q}
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Orchestrator ────────────────────────────────────────────────────────

export function DemoOrchestrator() {
  const router = useRouter();
  const { setLastTriageResult } = useAppStore();

  const [phase, setPhase] = useState<DemoPhase>("idle");
  const [agentStates, setAgentStates] = useState<AgentState[]>(
    DEMO_AGENT_STEPS.map((s) => ({ id: s.id, status: "pending" as AgentStatus }))
  );
  const [gujaratiText, setGujaratiText] = useState("");
  const [showEnglish, setShowEnglish] = useState(false);
  const [clinicianReady, setClinicianReady] = useState(false);
  const abortRef = useRef(false);

  // ── Helpers ───────────────────────────────────────────────────────────────

  function setAgentStatus(id: string, status: AgentStatus, output?: string) {
    setAgentStates((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status, output } : s))
    );
  }

  function resetAll() {
    abortRef.current = true;
    setPhase("idle");
    setGujaratiText("");
    setShowEnglish(false);
    setClinicianReady(false);
    setAgentStates(DEMO_AGENT_STEPS.map((s) => ({ id: s.id, status: "pending" })));
  }

  // ── Phase runner ──────────────────────────────────────────────────────────

  const runDemo = useCallback(async () => {
    abortRef.current = false;

    // PHASE: intro
    setPhase("intro");
    await sleep(2800);
    if (abortRef.current) return;

    // PHASE: voice — type out the Gujarati transcript character by character
    setPhase("voice");
    const chars = DEMO_TRANSCRIPT_GU.split("");
    let built = "";
    for (const ch of chars) {
      if (abortRef.current) return;
      built += ch;
      setGujaratiText(built);
      await sleep(26);
    }
    await sleep(600);
    setShowEnglish(true);
    await sleep(1000);
    if (abortRef.current) return;

    // Mark VOICE agent done
    setAgentStatus("voice", "done", DEMO_AGENT_STEPS.find((s) => s.id === "voice")!.output);

    // PHASE: agents — run each agent step in sequence
    setPhase("agents");
    const agentIds = ["extract", "rules", "llm", "merge", "teleconsult", "asha", "followup"];

    for (const id of agentIds) {
      if (abortRef.current) return;
      const step = DEMO_AGENT_STEPS.find((s) => s.id === id)!;
      setAgentStatus(id, "running");
      await sleep(step.durationMs);
      if (abortRef.current) return;
      setAgentStatus(id, "done", step.output);
      await sleep(180);
    }

    await sleep(600);
    if (abortRef.current) return;

    // Store triage in global store so consult page sees it
    setLastTriageResult({
      ...DEMO_TRIAGE_RESULT,
      symptomsRaw: DEMO_TRANSCRIPT_EN,
      disclaimer: DEMO_TRIAGE_RESULT.disclaimer,
    });

    // PHASE: triage result
    setPhase("triage_result");
    await sleep(3500);
    if (abortRef.current) return;

    // PHASE: clinician summary (loading → ready)
    setPhase("clinician");
    await sleep(1800);
    setClinicianReady(true);
    await sleep(3200);
    if (abortRef.current) return;

    // PHASE: booking confirmation
    setPhase("booking");
    await sleep(3000);
    if (abortRef.current) return;

    // PHASE: follow-up
    setPhase("followup");
    await sleep(2500);
    if (abortRef.current) return;

    // PHASE: complete
    setPhase("complete");
  }, [setLastTriageResult]);

  // ── Render helpers ────────────────────────────────────────────────────────

  const isRunning = phase !== "idle" && phase !== "complete";
  const currentAgentStep = agentStates.find((s) => s.status === "running");
  const doneCount = agentStates.filter((s) => s.status === "done").length;

  // ── Render ────────────────────────────────────────────────────────────────

  // IDLE: show Start Demo button
  if (phase === "idle") {
    return (
      <div className="space-y-6">
        {/* Hero card */}
        <div className="bg-gradient-to-br from-blue-700 to-blue-900 rounded-2xl p-6 text-white space-y-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center flex-shrink-0">
              <Activity className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold">JeevaSetu AI — Live Demo</h2>
              <p className="text-blue-200 text-sm mt-1 leading-relaxed">
                A guided 3-minute demonstration of the complete patient journey —
                from voice in a Dang village to doctor on screen.
              </p>
            </div>
          </div>

          {/* Journey steps preview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
            {[
              { emoji: "🎤", label: "Voice input" },
              { emoji: "🧠", label: "AI triage" },
              { emoji: "📱", label: "Teleconsult" },
              { emoji: "📅", label: "Follow-up" },
            ].map((item) => (
              <div key={item.label} className="bg-white/10 rounded-xl px-3 py-2.5 text-center">
                <div className="text-2xl mb-1">{item.emoji}</div>
                <p className="text-xs text-blue-100 font-medium">{item.label}</p>
              </div>
            ))}
          </div>

          {/* Agent list preview */}
          <div className="border-t border-white/20 pt-3">
            <p className="text-xs text-blue-300 mb-2 font-medium uppercase tracking-wide">Agents in this demo</p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_AGENT_STEPS.map((s) => (
                <span key={s.id} className="text-xs bg-white/10 text-blue-100 rounded-full px-2.5 py-1">
                  {s.emoji} {s.agent}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Scenario context */}
        <PatientContextCard />

        {/* Start button */}
        <button
          onClick={runDemo}
          className="w-full flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold py-5 rounded-2xl text-lg transition-colors shadow-lg tap-target"
        >
          <Play className="w-6 h-6" />
          Start Demo
        </button>

        <p className="text-center text-xs text-gray-400">
          Fully deterministic · No API calls · ~3 minutes · All data fictional
        </p>
      </div>
    );
  }

  // RUNNING / COMPLETE: show the demo in progress
  return (
    <div className="space-y-5">

      {/* Demo header bar */}
      <div className="flex items-center justify-between bg-blue-700 text-white rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2">
          {isRunning ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-300" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-green-300" />
          )}
          <span className="text-sm font-semibold">
            {phase === "complete" ? "Demo Complete" : "Demo Running"}
          </span>
          {isRunning && currentAgentStep && (
            <span className="text-xs text-blue-300 ml-1 hidden sm:inline">
              · {DEMO_AGENT_STEPS.find((s) => s.id === currentAgentStep.id)?.action ?? ""}
            </span>
          )}
        </div>
        <button
          onClick={resetAll}
          className="flex items-center gap-1.5 text-xs text-blue-200 hover:text-white border border-blue-500 hover:border-blue-300 rounded-lg px-3 py-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Demo
        </button>
      </div>

      {/* ── Phase: intro ─────────────────────────────────────────────────── */}
      {(phase === "intro" || phase !== "idle") && phase !== "complete" && (
        <>
          {phase === "intro" && (
            <>
              <PhaseLabel label="Step 1 — Remote Village, Dang District" />
              <PatientContextCard />
            </>
          )}
        </>
      )}

      {/* ── Phase: voice ─────────────────────────────────────────────────── */}
      {(phase === "voice" || ["agents", "triage_result", "clinician", "booking", "followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 2 — Patient Speaks Gujarati" />
          <VoiceTranscriptCard
            gujaratiText={gujaratiText}
            englishVisible={showEnglish}
          />
        </>
      )}

      {/* ── Phase: agents ────────────────────────────────────────────────── */}
      {(["agents", "triage_result", "clinician", "booking", "followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 3 — Multi-Agent Processing" />

          {/* Progress bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                style={{ width: `${(doneCount / DEMO_AGENT_STEPS.length) * 100}%` }}
              />
            </div>
            <span className="text-xs text-gray-500 font-medium tabular-nums flex-shrink-0">
              {doneCount}/{DEMO_AGENT_STEPS.length} agents
            </span>
          </div>

          {/* Agent timeline */}
          <div className="space-y-2">
            {DEMO_AGENT_STEPS.map((step) => {
              const state = agentStates.find((s) => s.id === step.id)!;
              return <AgentRow key={step.id} step={step} state={state} />;
            })}
          </div>
        </>
      )}

      {/* ── Phase: triage result ─────────────────────────────────────────── */}
      {(["triage_result", "clinician", "booking", "followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 4 — Risk Classification" />
          <TriageCard
            severity={DEMO_TRIAGE_RESULT.severity}
            rationale={DEMO_TRIAGE_RESULT.rationale}
            recommendations={DEMO_TRIAGE_RESULT.recommendations}
            disclaimer={DEMO_TRIAGE_RESULT.disclaimer}
            escalationRequired={DEMO_TRIAGE_RESULT.escalationRequired}
            confidence={DEMO_TRIAGE_RESULT.confidence}
            source={DEMO_TRIAGE_RESULT.source}
            llmProvider={DEMO_TRIAGE_RESULT.llmProvider}
            agentTrace={DEMO_TRIAGE_RESULT.agentTrace}
            onConnectDoctor={
              phase === "complete"
                ? () => router.push(`/patient/consult?session=${DEMO_TRIAGE_RESULT.sessionId}`)
                : undefined
            }
            onNewCheck={phase === "complete" ? resetAll : undefined}
          />
        </>
      )}

      {/* ── Phase: clinician summary ─────────────────────────────────────── */}
      {(["clinician", "booking", "followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 5 — AI Clinician Briefing" />
          <ClinicianSummaryPanel visible={clinicianReady} />
        </>
      )}

      {/* ── Phase: booking ───────────────────────────────────────────────── */}
      {(["booking", "followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 6 — Teleconsultation Booked" />
          <ConsultationConfirmed />
        </>
      )}

      {/* ── Phase: follow-up ─────────────────────────────────────────────── */}
      {(["followup", "complete"].includes(phase)) && (
        <>
          <PhaseLabel label="Step 7 — Follow-up Scheduled" />
          <FollowUpCreated />
        </>
      )}

      {/* ── Phase: complete ───────────────────────────────────────────────── */}
      {phase === "complete" && (
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-7 h-7 text-green-600" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Demo Complete</h3>
              <p className="text-sm text-green-700">End-to-end journey in under 3 minutes</p>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Agents used",       value: `${DEMO_AGENT_STEPS.length}` },
              { label: "Risk level",         value: "🔴 RED" },
              { label: "Priority set",       value: "EMERGENCY" },
              { label: "AI provider",        value: "IBM Granite" },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-green-100 rounded-xl p-3 text-center">
                <p className="text-sm font-bold text-gray-900">{item.value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="bg-white/80 rounded-xl px-4 py-3 border border-green-100">
            <p className="text-sm text-gray-700 leading-relaxed italic text-center">
              "In under 3 minutes, a rural patient with no literacy spoke Gujarati into a phone.
              The system heard her symptoms, classified the risk, explained why it was serious,
              connected her to a doctor, and scheduled a follow-up — all while keeping a
              qualified clinician responsible for every medical decision."
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={resetAll}
              className="flex-1 flex items-center justify-center gap-2 border-2 border-gray-300 text-gray-700 font-semibold py-3 rounded-xl hover:bg-gray-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Demo
            </button>
            <button
              onClick={() => router.push("/patient/consult?session=demo-triage-001")}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition-colors"
            >
              Book Teleconsult
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sticky reset during run */}
      {isRunning && (
        <div className="pb-2">
          <button
            onClick={resetAll}
            className="w-full flex items-center justify-center gap-2 text-sm text-gray-500 hover:text-gray-700 border border-gray-200 rounded-xl py-2.5 hover:bg-gray-50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>
      )}
    </div>
  );
}
