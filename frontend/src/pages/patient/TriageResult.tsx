/**
 * TriageResult — displays the structured triage assessment.
 *
 * 4-level risk display: GREEN | YELLOW | ORANGE | RED
 * RED: full emergency escalation panel with nearest PHC.
 * ORANGE: same-day prompt evaluation banner.
 * ALL: mandatory safety disclaimer — always visible, never hidden.
 *
 * SAFETY: This screen never claims to provide a medical diagnosis.
 */

import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert,
  Phone, Video, RefreshCw, Brain, ChevronDown, ChevronUp,
  MapPin, Clock, Activity, Info, Zap,
} from 'lucide-react'
import { Disclaimer } from '@/components/ui'
import type { TriageResultSchema } from '@/lib/triageTypes'
import { RISK_CONFIG, MANDATORY_DISCLAIMER } from '@/lib/triageTypes'
import { PHCS } from '@/lib/mockData'

// ── Risk level icons ──────────────────────────────────────────────────────────
const RISK_ICONS = {
  green:  CheckCircle2,
  yellow: AlertTriangle,
  orange: AlertCircle,
  red:    ShieldAlert,
}

// ── Nearest PHC (mock — uses first PHC; real impl would use geolocation) ──────
const NEAREST_PHC = PHCS[0]

// ── Component ─────────────────────────────────────────────────────────────────
export default function TriageResult() {
  const navigate = useNavigate()
  const [result, setResult] = useState<TriageResultSchema | null>(null)
  const [showReasoning, setShowReasoning] = useState(false)
  const [showTrace, setShowTrace] = useState(false)
  const [dismissed108, setDismissed108] = useState(false)

  // Load result from sessionStorage (written by VoiceTriage after API call)
  useEffect(() => {
    const raw = sessionStorage.getItem('triage_result')
    if (raw) {
      try {
        setResult(JSON.parse(raw))
      } catch {
        navigate('/patient/triage', { replace: true })
      }
    } else {
      // No result — redirect back
      navigate('/patient/triage', { replace: true })
    }
  }, [navigate])

  if (!result) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Loading result…</p>
        </div>
      </div>
    )
  }

  const cfg = RISK_CONFIG[result.risk_level] ?? RISK_CONFIG.yellow
  const Icon = RISK_ICONS[result.risk_level] ?? AlertTriangle
  const isRed = result.risk_level === 'red'
  const isOrange = result.risk_level === 'orange'

  return (
    <div className="min-h-screen bg-slate-50">

      {/* ── Top nav ── */}
      <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-3">
        <Link to="/patient/triage" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 transition-colors tap-target">
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </Link>
        <span className="text-sm font-medium text-slate-600">Triage Result</span>
        <Link to="/patient/triage"
          className="ml-auto flex items-center gap-1 text-xs text-blue-600 font-medium hover:underline tap-target px-2 py-1">
          <RefreshCw className="w-3 h-3" /> New check
        </Link>
      </div>

      <div className="max-w-lg mx-auto px-4 py-5 space-y-4 animate-slide-up pb-12">

        {/* ── RED: Full emergency banner ── */}
        {isRed && !dismissed108 && (
          <div className="bg-red-600 rounded-2xl p-5 text-white shadow-xl shadow-red-900/30 animate-slide-up">
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 bg-white/20 rounded-xl">
                <ShieldAlert className="w-7 h-7 animate-pulse" />
              </div>
              <div>
                <h2 className="font-black text-xl">Emergency — Call 108 Now</h2>
                <p className="text-red-200 text-sm mt-0.5">Urgent medical attention required</p>
              </div>
            </div>

            {/* 108 button */}
            <a href="tel:108"
              className="flex items-center justify-center gap-3 w-full py-4 bg-white text-red-600 font-black text-xl rounded-xl tap-target hover:bg-red-50 transition-colors shadow-lg mb-3">
              <Phone className="w-6 h-6" />
              📞 Call 108
            </a>

            {/* Nearest PHC */}
            <div className="bg-red-700/50 rounded-xl p-3 flex items-start gap-3">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-red-300" />
              <div>
                <p className="text-xs text-red-300 font-semibold uppercase tracking-wide">Nearest PHC</p>
                <p className="text-white font-semibold text-sm">{NEAREST_PHC.name}</p>
                <p className="text-red-200 text-xs">{NEAREST_PHC.address ?? `${NEAREST_PHC.district} district`}</p>
                {NEAREST_PHC.phone && (
                  <a href={`tel:${NEAREST_PHC.phone}`} className="text-white text-xs underline mt-0.5 inline-block">
                    {NEAREST_PHC.phone}
                  </a>
                )}
              </div>
            </div>

            <button onClick={() => setDismissed108(true)}
              className="w-full mt-3 text-xs text-red-300 hover:text-white transition-colors py-1">
              I have already called 108 — show assessment →
            </button>
          </div>
        )}

        {/* ── ORANGE: Same-day evaluation banner ── */}
        {isOrange && (
          <div className="bg-orange-50 border border-orange-300 rounded-2xl p-4 flex items-start gap-3">
            <div className="p-2 bg-orange-100 rounded-xl shrink-0">
              <Zap className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <h3 className="font-bold text-orange-800">Same-Day Medical Evaluation Needed</h3>
              <p className="text-orange-700 text-sm mt-0.5">
                Your symptoms require prompt attention today. Visit your nearest PHC or contact your ASHA worker.
              </p>
              <div className="flex gap-2 mt-3">
                <a href="tel:108"
                  className="flex items-center gap-1.5 text-xs bg-orange-600 text-white px-3 py-2 rounded-lg font-semibold tap-target">
                  <Phone className="w-3.5 h-3.5" /> Call 108
                </a>
                <Link to="/patient/teleconsult"
                  className="flex items-center gap-1.5 text-xs bg-orange-100 text-orange-700 border border-orange-300 px-3 py-2 rounded-lg font-semibold tap-target">
                  <Video className="w-3.5 h-3.5" /> See Doctor
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ── Main result card ── */}
        <div className="card overflow-hidden shadow-lg">

          {/* Gradient header */}
          <div className={`bg-gradient-to-br ${cfg.headerBg} p-5 text-white`}>
            <div className="flex items-start gap-4">
              <div className="p-3 bg-white/20 rounded-2xl shrink-0">
                <Icon className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white/70 text-[10px] font-bold uppercase tracking-widest mb-0.5">
                  Preliminary Triage Assessment
                </p>
                <h2 className="text-2xl font-black leading-tight">{cfg.label}</h2>
                <p className="text-white/80 text-xs font-gujarati mt-0.5">{cfg.labelGu}</p>
                <div className="mt-2 inline-flex items-center gap-1.5 bg-white/20 rounded-full px-2.5 py-1">
                  <Clock className="w-3 h-3 text-white/70" />
                  <span className="text-xs text-white/80 font-medium">{cfg.urgency}</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-white/60 text-[10px] font-semibold uppercase">Confidence</p>
                <p className="text-2xl font-black">{Math.round(result.confidence * 100)}%</p>
                <p className="text-white/60 text-[10px]">{result.source}</p>
              </div>
            </div>

            {/* AI provider badge */}
            <div className="mt-3 flex items-center gap-2 bg-white/10 rounded-xl px-3 py-2">
              <Brain className="w-3.5 h-3.5 text-white/70" />
              <span className="text-xs text-white/80 font-medium">
                IBM Granite · {result.ai_provider} · {result.source}
              </span>
            </div>
          </div>

          {/* Escalation strip — shown inside card too for non-dismissed RED */}
          {result.escalation_required && (
            <div className="bg-red-600 px-4 py-2.5 flex items-center gap-2 text-white">
              <AlertCircle className="w-4 h-4 shrink-0 animate-pulse" />
              <p className="text-xs font-bold">Emergency escalation required — contact healthcare provider now</p>
            </div>
          )}

          <div className="p-5 space-y-5">

            {/* ── Detected symptoms ── */}
            {result.symptoms.length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">
                  Symptoms Detected
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.symptoms.map(s => (
                    <span key={s}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-medium rounded-full border border-slate-200 capitalize">
                      <Activity className="w-3 h-3 text-slate-400" />
                      {s}
                    </span>
                  ))}
                </div>
                {result.duration && (
                  <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Duration: {result.duration}
                  </p>
                )}
              </div>
            )}

            {/* ── Warning signs ── */}
            {result.warning_signs.length > 0 && (
              <div className={`${cfg.bg} ${cfg.border} border rounded-xl p-3`}>
                <p className={`text-xs font-bold uppercase tracking-wide mb-2 ${cfg.color}`}>
                  Warning Signs Identified
                </p>
                <ul className="space-y-1">
                  {result.warning_signs.map(w => (
                    <li key={w} className={`text-sm flex items-start gap-2 ${cfg.color}`}>
                      <span className="mt-0.5">⚠</span>
                      <span className="font-medium">{w}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* ── Recommended actions ── */}
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">
                Recommended Actions
              </p>

              {/* Headline action */}
              <div className={`${cfg.bg} ${cfg.border} border rounded-xl p-3 mb-3`}>
                <p className={`font-bold text-sm ${cfg.color}`}>{result.recommended_action}</p>
              </div>

              {/* Full list */}
              <ol className="space-y-2.5">
                {result.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span
                      className={`w-6 h-6 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isRed ? 'bg-red-600' : isOrange ? 'bg-orange-500' : 'bg-blue-600'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="text-sm text-slate-700 leading-relaxed">{rec}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* ── Requires human review ── */}
            {result.requires_human_review && (
              <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-200 rounded-xl p-3">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p className="text-sm text-blue-700">
                  <span className="font-bold">Human review recommended.</span>{' '}
                  This assessment should be reviewed by a qualified ASHA worker, PHC nurse, or doctor.
                </p>
              </div>
            )}

            {/* ── Reasoning / Explainability ── */}
            {result.reasoning.length > 0 && (
              <div>
                <button
                  onClick={() => setShowReasoning(!showReasoning)}
                  className="flex items-center gap-1.5 text-sm text-blue-600 font-medium hover:underline w-full text-left tap-target"
                >
                  {showReasoning ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  Why this result?
                </button>
                {showReasoning && (
                  <div className="mt-2 bg-slate-50 rounded-xl p-4 text-sm text-slate-600 leading-relaxed space-y-1.5 animate-slide-up">
                    {result.reasoning.map((r, i) => (
                      <p key={i} className="flex items-start gap-2">
                        <span className="text-slate-400 shrink-0">→</span>
                        {r}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Agent trace ── */}
            {result.agent_trace && result.agent_trace.length > 0 && (
              <div>
                <button
                  onClick={() => setShowTrace(!showTrace)}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 w-full text-left tap-target"
                >
                  <Brain className="w-3.5 h-3.5" />
                  {showTrace ? 'Hide' : 'Show'} AI agent trace
                </button>
                {showTrace && (
                  <div className="mt-2 bg-slate-900 rounded-xl p-4 text-xs font-mono space-y-2 overflow-x-auto animate-slide-up">
                    {result.agent_trace.map(step => (
                      <div key={step.step} className="border-b border-slate-800 pb-2 last:border-0 last:pb-0">
                        <p className="text-green-400">
                          → Step {step.step}: <span className="text-blue-400">{step.action}</span>
                          <span className="text-slate-500 ml-2">+{step.elapsed_ms}ms</span>
                        </p>
                        <p className="text-slate-500 text-[10px] mt-0.5 truncate">
                          obs: {step.observation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Mandatory disclaimer — ALWAYS shown, cannot be hidden ── */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-amber-800 text-xs leading-relaxed font-medium">
                {result.disclaimer || MANDATORY_DISCLAIMER}
              </p>
            </div>

            {/* ── Action buttons ── */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Link
                to="/patient/teleconsult"
                className="btn-primary justify-center text-sm"
              >
                <Video className="w-4 h-4" /> See Doctor
              </Link>
              <a
                href="tel:108"
                className={`flex items-center justify-center gap-2 font-semibold px-4 py-3 rounded-xl transition-all tap text-sm ${
                  isRed
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <Phone className="w-4 h-4" /> Call 108
              </a>
            </div>

            <Link
              to="/patient/triage"
              className="btn-ghost w-full justify-center text-slate-500 text-sm"
            >
              <RefreshCw className="w-4 h-4" /> Start new check
            </Link>
          </div>
        </div>

        {/* ── Bottom emergency shortcut (RED only) ── */}
        {isRed && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
            <p className="text-red-700 text-sm font-bold mb-2">Still need emergency help?</p>
            <a href="tel:108"
              className="inline-flex items-center gap-2 bg-red-600 text-white font-bold px-6 py-3 rounded-xl tap-target hover:bg-red-700 transition-colors">
              <Phone className="w-5 h-5" /> Call 108 Again
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
