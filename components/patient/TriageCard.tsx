"use client";

import { cn } from "@/lib/utils/helpers";
import { DisclaimerBanner } from "@/components/layout/DisclaimerBanner";
import { SEVERITY_LABELS } from "@/lib/risk/severity-levels";
import type { SeverityLevel } from "@/lib/risk/severity-levels";
import { useAppStore } from "@/lib/store/app-store";
import {
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  PhoneCall,
  Cpu,
  Zap,
  GitMerge,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface AgentStep {
  step: number;
  action: string;
  input: string;
  output: string;
  timestamp: number;
}

export interface TriageCardProps {
  severity: SeverityLevel;
  rationale: string;
  recommendations: string[];
  disclaimer: string;
  escalationRequired: boolean;
  confidence: number;
  source?: "rule-based" | "llm" | "hybrid";
  llmProvider?: string;
  agentTrace?: AgentStep[];
  onConnectDoctor?: () => void;
  onNewCheck?: () => void;
}

// ─── Severity config ────────────────────────────────────────────────────────

const SEVERITY_CONFIG = {
  GREEN: {
    bg: "bg-green-50 border-green-300",
    header: "bg-green-600",
    icon: CheckCircle2,
    iconColor: "text-white",
    badge: "bg-green-100 text-green-800",
    impactLine: "Your symptoms appear mild. Most cases like this resolve with rest and hydration.",
  },
  YELLOW: {
    bg: "bg-yellow-50 border-yellow-300",
    header: "bg-yellow-500",
    icon: AlertTriangle,
    iconColor: "text-white",
    badge: "bg-yellow-100 text-yellow-800",
    impactLine: "Medical evaluation is recommended. Over 60% of similar cases in Gujarat rural areas are managed successfully at the nearest PHC.",
  },
  RED: {
    bg: "bg-red-50 border-red-300",
    header: "bg-red-600",
    icon: AlertCircle,
    iconColor: "text-white",
    badge: "bg-red-100 text-red-800",
    impactLine: "This case needs immediate attention. In Dang and Narmada districts, teleconsultation connects patients to doctors in under 10 minutes — without travelling 80+ km.",
  },
};

// ─── AI provider badge ──────────────────────────────────────────────────────

const PROVIDER_LABEL: Record<string, { label: string; color: string }> = {
  granite:     { label: "IBM Granite",  color: "bg-blue-900 text-blue-100" },
  gemini:      { label: "Gemini",       color: "bg-purple-100 text-purple-800" },
  groq:        { label: "Groq",         color: "bg-orange-100 text-orange-800" },
  mock:        { label: "Mock Mode",    color: "bg-gray-200 text-gray-600" },
  "rule-based": { label: "Rule Engine", color: "bg-slate-100 text-slate-700" },
};

// ─── Agent trace step icons / labels ───────────────────────────────────────

const ACTION_CONFIG: Record<string, { label: string; icon: typeof Cpu }> = {
  "extractSymptoms":    { label: "Symptom extraction",          icon: ListChecks },
  "classifyRisk:rules": { label: "Rule-based classifier",       icon: ShieldCheck },
  "classifyRisk:llm":   { label: "AI risk classification",      icon: Cpu },
  "mergeResults":       { label: "Conservative merge (AI + rules)", icon: GitMerge },
};

function StepBadge({ action, output, timestamp }: AgentStep) {
  const cfg = ACTION_CONFIG[action];
  const Icon = cfg?.icon ?? Zap;
  const label = cfg?.label ?? action;

  // Collapse long JSON output to a readable summary
  let summary = output;
  try {
    const parsed = JSON.parse(output);
    if (parsed?.severity) summary = `Severity: ${parsed.severity}`;
    else if (parsed?.primary) summary = `Symptoms: ${(parsed.primary as string[]).slice(0, 2).join(", ")}`;
    else if (output.startsWith("FAILED")) summary = "⚠ Failed — using fallback";
    else summary = output.length > 60 ? output.slice(0, 60) + "…" : output;
  } catch {
    summary = output.length > 60 ? output.slice(0, 60) + "…" : output;
  }

  return (
    <div className="flex items-start gap-2 text-xs">
      <div className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-100 flex items-center justify-center mt-0.5">
        <Icon className="w-3 h-3 text-blue-700" />
      </div>
      <div className="flex-1 min-w-0">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="text-gray-400 ml-1.5">+{timestamp}ms</span>
        <p className="text-gray-500 mt-0.5 leading-relaxed">{summary}</p>
      </div>
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────

export function TriageCard({
  severity,
  rationale,
  recommendations,
  disclaimer,
  escalationRequired,
  confidence,
  source,
  llmProvider,
  agentTrace,
  onConnectDoctor,
  onNewCheck,
}: TriageCardProps) {
  const { locale } = useAppStore();
  const [showRationale, setShowRationale] = useState(false);
  const [showTrace, setShowTrace] = useState(false);

  const cfg = SEVERITY_CONFIG[severity];
  const Icon = cfg.icon;
  const label = SEVERITY_LABELS[severity][locale as keyof typeof SEVERITY_LABELS.GREEN] ?? SEVERITY_LABELS[severity].en;

  // Determine the provider badge to display
  // Priority: actual LLM provider → source → nothing
  const providerKey = llmProvider ?? (source === "rule-based" ? "rule-based" : undefined);
  const providerBadge = providerKey ? PROVIDER_LABEL[providerKey] : null;

  return (
    <div className={cn("rounded-2xl border-2 overflow-hidden shadow-lg", cfg.bg)}>
      {/* Header */}
      <div className={cn("px-6 py-5 flex items-center gap-4", cfg.header)}>
        <div className="p-2 bg-white/20 rounded-full">
          <Icon className={cn("w-8 h-8", cfg.iconColor)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white/80 text-xs font-medium uppercase tracking-wider">Triage Result</p>
          <h2 className="text-white text-2xl font-bold leading-tight">{label}</h2>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-white/70 text-xs">AI indicator</p>
          <p className="text-white font-semibold">{Math.round(confidence * 100)}%</p>
          <p className="text-white/60 text-[10px] leading-tight">not a clinical score</p>
        </div>
      </div>

      {/* Provider + source bar */}
      {(providerBadge || source) && (
        <div className="px-6 py-2 bg-black/5 border-b border-black/5 flex items-center gap-2 flex-wrap">
          {providerBadge && (
            <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1", providerBadge.color)}>
              <Cpu className="w-3 h-3" />
              {providerBadge.label}
            </span>
          )}
          {source && (
            <span className="text-xs text-gray-500 font-medium">
              {source === "hybrid" && "Rule engine + AI merged (conservative)"}
              {source === "rule-based" && "Rule-based only (AI unavailable)"}
              {source === "llm" && "AI classification"}
            </span>
          )}
        </div>
      )}

      <div className="p-6 space-y-4">
        {/* Escalation alert */}
        {escalationRequired && (
          <div className="flex items-center gap-2 bg-red-600 text-white px-4 py-3 rounded-lg font-medium">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>This case requires immediate medical attention. A doctor has been notified.</span>
          </div>
        )}

        {/* Impact line — Gujarat context */}
        <p className="text-sm text-gray-600 italic leading-relaxed border-l-4 border-blue-300 pl-3">
          {cfg.impactLine}
        </p>

        {/* Recommendations */}
        <div>
          <h3 className="font-semibold text-gray-800 mb-2">Recommended Next Steps</h3>
          <ul className="space-y-2">
            {recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2 text-gray-700">
                <span className="flex-shrink-0 w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold mt-0.5">
                  {i + 1}
                </span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Rationale toggle */}
        <button
          onClick={() => setShowRationale(!showRationale)}
          className="flex items-center gap-1.5 text-sm text-blue-700 font-medium hover:underline"
        >
          {showRationale ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          Why this result?
        </button>
        {showRationale && (
          <p className="text-sm text-gray-600 bg-white/70 rounded-lg px-4 py-3 leading-relaxed">
            {rationale}
          </p>
        )}

        {/* Agent trace toggle — only shown if trace data available */}
        {agentTrace && agentTrace.length > 0 && (
          <>
            <button
              onClick={() => setShowTrace(!showTrace)}
              className="flex items-center gap-1.5 text-sm text-slate-600 font-medium hover:underline"
            >
              {showTrace ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              How the AI decided this ({agentTrace.length} steps)
            </button>
            {showTrace && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">Agent Reasoning Trace</p>
                {agentTrace.map((step) => (
                  <StepBadge key={step.step} {...step} />
                ))}
                <p className="text-xs text-slate-400 mt-2 pt-2 border-t border-slate-200">
                  Conservative merge: when rule-based and AI disagree, the higher severity wins.
                </p>
              </div>
            )}
          </>
        )}

        {/* Disclaimer */}
        <DisclaimerBanner text={disclaimer} />

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          {onConnectDoctor && (
            <button
              onClick={onConnectDoctor}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-xl transition-colors tap-target"
            >
              <PhoneCall className="w-5 h-5" />
              Connect to Doctor
            </button>
          )}
          {onNewCheck && (
            <button
              onClick={onNewCheck}
              className="flex-1 border-2 border-gray-300 text-gray-700 font-medium py-3 rounded-xl hover:bg-gray-50 transition-colors tap-target"
            >
              New Check
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
