"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { VoiceInput } from "@/components/patient/VoiceInput";
import { TriageCard } from "@/components/patient/TriageCard";
import { DemoOrchestrator } from "@/components/demo/DemoOrchestrator";
import { useAppStore } from "@/lib/store/app-store";
import { TRIAGE_DISCLAIMER } from "@/lib/utils/i18n";
import { Loader2, Stethoscope, AlertCircle, Play, X } from "lucide-react";
import type { SeverityLevel } from "@/lib/risk/severity-levels";

interface AgentStep {
  step: number;
  action: string;
  input: string;
  output: string;
  timestamp: number;
}

interface TriageApiResult {
  sessionId: string;
  severity: SeverityLevel;
  rationale: string;
  recommendations: string[];
  disclaimer: string;
  escalationRequired: boolean;
  confidence: number;
  source: "rule-based" | "llm" | "hybrid";
  llmProvider?: string;
  agentTrace?: AgentStep[];
  symptomsStructured?: unknown;
}

// ─── Localised labels ────────────────────────────────────────────────────────

const LABELS = {
  gu: {
    welcome: "જીવાસેતુ AI",
    subtitle: "ગ્રામીણ ગુજરાત માટે AI-સહાયિત આરોગ્ય",
    prompt: "તમારા લક્ષણો બોલો અથવા ટાઈપ કરો",
    placeholder: "તમને શું તકલીફ છે? (ઉ.દ. તાવ, માથાનો દુઃખાવો, ઉધરસ)",
    submit: "લક્ષણ તપાસો",
    loading: "AI વિશ્લેષણ કરી રહ્યો છે…",
    voiceError: "અવાજ સ્વીકારી ન શક્યા. ટાઈપ કરો.",
    langSupport: "ગુજરાતી · હિન્દી · English",
    degraded: "AI ઉપલબ્ધ નથી — નિયમ-આધારિત સ્ક્રીન ઉપયોગ કરી રહ્યા છીએ",
  },
  hi: {
    welcome: "जीवासेतु AI",
    subtitle: "ग्रामीण गुजरात के लिए AI-सहायित स्वास्थ्य",
    prompt: "अपने लक्षण बोलें या टाइप करें",
    placeholder: "आपको क्या तकलीफ है? (जैसे: बुखार, सिरदर्द, खांसी)",
    submit: "लक्षण जांचें",
    loading: "AI विश्लेषण हो रहा है…",
    voiceError: "आवाज नहीं पकड़ी। टाइप करें।",
    langSupport: "ગુજરાતી · हिन्दी · English",
    degraded: "AI उपलब्ध नहीं — नियम-आधारित स्क्रीन उपयोग हो रही है",
  },
  en: {
    welcome: "JeevaSetu AI",
    subtitle: "AI-assisted healthcare for rural Gujarat",
    prompt: "Speak or type your symptoms",
    placeholder: "What are you experiencing? (e.g. fever, headache, cough)",
    submit: "Check Symptoms",
    loading: "AI is analysing…",
    voiceError: "Could not capture voice. Please type.",
    langSupport: "Gujarati · Hindi · English",
    degraded: "AI unavailable — using rule-based screening",
  },
};

export default function PatientHome() {
  const { data: session } = useSession();
  const { locale, setLastTriageResult } = useAppStore();
  const router = useRouter();

  const [mode, setMode] = useState<"normal" | "demo">("normal");
  const [symptomsText, setSymptomsText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TriageApiResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lbl = LABELS[locale as keyof typeof LABELS] ?? LABELS.en;

  async function handleSubmit() {
    if (!symptomsText.trim() || isLoading) return;
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/v1/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptomsRaw: symptomsText, locale, includeTrace: true }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        if (body?.severity) {
          setResult({ ...body, sessionId: body.sessionId ?? "" });
          setLastTriageResult({ ...body, symptomsRaw: symptomsText });
          return;
        }
        throw new Error("Triage request failed");
      }

      const data: TriageApiResult = await res.json();
      setResult(data);
      setLastTriageResult({ ...data, symptomsRaw: symptomsText });
    } catch {
      setError(
        locale === "gu" ? "ભૂલ થઈ. ફરી પ્રયાસ કરો."
        : locale === "hi" ? "कुछ गलत हुआ। फिर से प्रयास करें।"
        : "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleReset() {
    setResult(null);
    setSymptomsText("");
    setError(null);
  }

  // ── Demo mode ──────────────────────────────────────────────────────────────
  if (mode === "demo") {
    return (
      <div className="space-y-4">
        {/* Demo mode header */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide bg-amber-100 border border-amber-200 rounded-full px-3 py-1 inline-block">
              🎬 Hackathon Demo Mode
            </p>
          </div>
          <button
            onClick={() => setMode("normal")}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Exit Demo
          </button>
        </div>
        <DemoOrchestrator />
      </div>
    );
  }

  // ── Normal mode ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center pt-4">
        <div className="flex items-center justify-center gap-3 mb-2">
          <Stethoscope className="w-8 h-8 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">{lbl.welcome}</h1>
        </div>
        <p className="text-gray-500 text-sm">{lbl.subtitle}</p>
        {session?.user?.name && (
          <p className="text-blue-600 text-sm mt-1">
            👋 {session.user.name}
          </p>
        )}
      </div>

      {/* Triage result */}
      {result && !isLoading ? (
        <>
          {result.source === "rule-based" && !result.llmProvider && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-amber-800 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {lbl.degraded}
            </div>
          )}
          <TriageCard
            severity={result.severity}
            rationale={result.rationale}
            recommendations={result.recommendations}
            disclaimer={result.disclaimer ?? TRIAGE_DISCLAIMER[locale as keyof typeof TRIAGE_DISCLAIMER]}
            escalationRequired={result.escalationRequired}
            confidence={result.confidence}
            source={result.source}
            llmProvider={result.llmProvider}
            agentTrace={result.agentTrace}
            onConnectDoctor={() => router.push(`/patient/consult?session=${result.sessionId}`)}
            onNewCheck={handleReset}
          />
        </>
      ) : (
        <>
          {/* Start Demo button — always visible above the form */}
          <button
            onClick={() => setMode("demo")}
            className="w-full flex items-center gap-3 bg-gradient-to-r from-blue-700 to-blue-900 hover:from-blue-800 hover:to-blue-950 text-white rounded-2xl px-5 py-4 shadow-sm transition-all group"
          >
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
              <Play className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-left flex-1">
              <p className="font-bold text-sm">Start Demo</p>
              <p className="text-xs text-blue-200">
                Watch the complete patient journey — Gujarati voice → AI triage → teleconsult
              </p>
            </div>
            <span className="text-xs bg-white/20 rounded-full px-2.5 py-1 font-medium flex-shrink-0">
              ~3 min
            </span>
          </button>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-xs text-gray-400 font-medium">or check your own symptoms</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          {/* Voice input */}
          <div className="flex flex-col items-center gap-4 py-4">
            <p className="text-sm font-medium text-gray-600">{lbl.prompt}</p>
            <VoiceInput
              onTranscript={(text) => setSymptomsText((prev) => (prev ? `${prev} ${text}` : text))}
              onError={(e) => setError(e)}
              disabled={isLoading}
            />
            <p className="text-xs text-gray-400">{lbl.langSupport}</p>
          </div>

          {/* Text input */}
          <div className="space-y-3">
            <textarea
              value={symptomsText}
              onChange={(e) => setSymptomsText(e.target.value)}
              placeholder={lbl.placeholder}
              rows={4}
              disabled={isLoading}
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-base resize-none focus:outline-none focus:border-blue-400 bg-white disabled:bg-gray-50"
            />

            {error && (
              <p className="text-sm text-red-600 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </p>
            )}

            <button
              onClick={handleSubmit}
              disabled={!symptomsText.trim() || isLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-4 rounded-xl text-lg transition-colors tap-target flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {lbl.loading}
                </>
              ) : (
                lbl.submit
              )}
            </button>
          </div>

          {/* Disclaimer */}
          <p className="text-center text-xs text-gray-400 px-4 leading-relaxed">
            {TRIAGE_DISCLAIMER[locale as keyof typeof TRIAGE_DISCLAIMER]}
          </p>
        </>
      )}
    </div>
  );
}
