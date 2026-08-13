/**
 * TriageCard — legacy reusable card for displaying triage results.
 * Used by ASHA worker screens and other contexts.
 * For the main patient triage flow, see pages/patient/TriageResult.tsx.
 */
import { useState } from 'react'
import { AlertCircle, CheckCircle2, AlertTriangle, ShieldAlert, ChevronDown, ChevronUp, PhoneCall } from 'lucide-react'
import { DisclaimerBanner } from '@/components/layout/DisclaimerBanner'
import { useAppStore } from '@/store/app'
import { RISK_CONFIG, MANDATORY_DISCLAIMER, type RiskLevel } from '@/lib/triageTypes'

export interface TriageCardResult {
  session_id: string
  risk_level: RiskLevel
  recommendations: string[]
  reasoning: string[]
  warning_signs: string[]
  disclaimer: string
  escalation_required: boolean
  requires_human_review: boolean
  confidence: number
  source: string
  ai_provider: string
}

interface TriageCardProps {
  result: TriageCardResult
  onConnectDoctor?: () => void
  onNewCheck?: () => void
}

const ICONS = {
  green:  CheckCircle2,
  yellow: AlertTriangle,
  orange: AlertCircle,
  red:    ShieldAlert,
}

export function TriageCard({ result, onConnectDoctor, onNewCheck }: TriageCardProps) {
  const [showReasoning, setShowReasoning] = useState(false)
  const cfg = RISK_CONFIG[result.risk_level] ?? RISK_CONFIG.yellow
  const Icon = ICONS[result.risk_level] ?? AlertTriangle

  return (
    <div className={`rounded-2xl border-2 overflow-hidden shadow-lg ${cfg.bg} ${cfg.border}`}>
      {/* Header */}
      <div className={`px-5 py-4 flex items-center gap-4 bg-gradient-to-r ${cfg.headerBg}`}>
        <div className="p-2 bg-white/20 rounded-full">
          <Icon className="w-7 h-7 text-white" />
        </div>
        <div className="flex-1">
          <p className="text-white/70 text-[10px] font-bold uppercase tracking-widest">Preliminary Triage</p>
          <h2 className="text-white text-xl font-bold">{cfg.label}</h2>
          <p className="text-white/70 text-xs font-gujarati">{cfg.labelGu}</p>
        </div>
        <div className="text-right">
          <p className="text-white/70 text-xs">Confidence</p>
          <p className="text-white font-semibold">{Math.round(result.confidence * 100)}%</p>
          <p className="text-white/50 text-[10px]">{result.ai_provider}</p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Emergency escalation */}
        {result.escalation_required && (
          <div className="flex items-center gap-2 bg-red-600 text-white px-4 py-3 rounded-xl font-medium text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 animate-pulse" />
            <span>Emergency — contact a doctor or call 108 immediately.</span>
          </div>
        )}

        {/* Warning signs */}
        {result.warning_signs.length > 0 && (
          <div className={`${cfg.bg} ${cfg.border} border rounded-xl p-3`}>
            <p className={`text-xs font-bold uppercase mb-1.5 ${cfg.color}`}>Warning Signs</p>
            <ul className="space-y-1">
              {result.warning_signs.map(w => (
                <li key={w} className={`text-sm flex items-start gap-1.5 ${cfg.color}`}>
                  <span>⚠</span> {w}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Recommendations */}
        <div>
          <h3 className="font-semibold text-slate-800 mb-2 text-sm">Recommended Actions</h3>
          <ol className="space-y-2">
            {result.recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2 text-slate-700 text-sm">
                <span className="shrink-0 w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold mt-0.5">
                  {i + 1}
                </span>
                {rec}
              </li>
            ))}
          </ol>
        </div>

        {/* Reasoning */}
        {result.reasoning.length > 0 && (
          <>
            <button onClick={() => setShowReasoning(!showReasoning)}
              className="flex items-center gap-1.5 text-sm text-blue-600 font-medium hover:underline tap-target">
              {showReasoning ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              Why this result?
            </button>
            {showReasoning && (
              <div className="bg-white/60 rounded-xl px-4 py-3 space-y-1">
                {result.reasoning.map((r, i) => (
                  <p key={i} className="text-sm text-slate-600 flex items-start gap-1.5">
                    <span className="text-slate-400">→</span> {r}
                  </p>
                ))}
              </div>
            )}
          </>
        )}

        {/* Disclaimer — always shown */}
        <DisclaimerBanner text={result.disclaimer || MANDATORY_DISCLAIMER} />

        {/* Action buttons */}
        <div className="flex gap-3 pt-1">
          {onConnectDoctor && (
            <button onClick={onConnectDoctor}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-xl transition-colors tap-target text-sm">
              <PhoneCall className="w-4 h-4" />
              Connect to Doctor
            </button>
          )}
          {onNewCheck && (
            <button onClick={onNewCheck}
              className="flex-1 border-2 border-slate-200 text-slate-700 font-medium py-3 rounded-xl hover:bg-slate-50 transition-colors tap-target text-sm">
              New Check
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
