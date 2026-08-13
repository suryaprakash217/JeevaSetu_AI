/**
 * Canonical triage result schema.
 *
 * Matches backend TriageResponse and TriageOutput dataclass exactly.
 * 4-level risk scale: green | yellow | orange | red
 *
 * SAFETY: disclaimer is ALWAYS displayed — never hidden, never overridden.
 */

export type RiskLevel = 'green' | 'yellow' | 'orange' | 'red'

/** Full structured triage result returned by the agent / mock */
export interface TriageResultSchema {
  session_id: string
  /** 4-level risk: green | yellow | orange | red */
  risk_level: RiskLevel
  /** Flat list of detected symptoms (for display) */
  symptoms: string[]
  /** How long symptoms have been present, or null */
  duration: string | null
  /** Alarming features identified during triage */
  warning_signs: string[]
  /** Single most important recommended action (headline) */
  recommended_action: string
  /** Full ordered list of recommended actions */
  recommendations: string[]
  /** Explainability chain — reasons for the classification */
  reasoning: string[]
  /** True for yellow, orange, red — always requires a human provider review */
  requires_human_review: boolean
  /** True only for RED — triggers emergency escalation */
  escalation_required: boolean
  /**
   * ALWAYS shown — hard-coded, never AI-generated.
   * "This is a preliminary AI-assisted triage assessment, not a medical diagnosis."
   */
  disclaimer: string
  confidence: number
  source: 'rule_based' | 'ibm_granite' | 'hybrid'
  ai_provider: string
  symptoms_structured: SymptomsStructured | null
  agent_trace: AgentTraceStep[] | null
  created_at: string
}

export interface SymptomsStructured {
  primary: string[]
  associated: string[]
  duration: string | null
  severity_reported: 'mild' | 'moderate' | 'severe' | null
  vital_concerns: string[]
  warning_signs: string[]
  history: string[]
  age: number | null
  sex: string | null
  language_detected: string
}

export interface AgentTraceStep {
  step: number
  action: string
  input: string
  observation: string
  elapsed_ms: number
}

// ── Risk level display config ─────────────────────────────────────────────────

export interface RiskConfig {
  label: string
  labelGu: string
  labelShort: string
  color: string          // Tailwind text color
  bg: string             // Tailwind bg color
  headerBg: string       // gradient class
  badgeBg: string
  dotColor: string       // hex for inline styles
  border: string
  icon: string           // emoji fallback
  urgency: string        // "Routine" | "Consult" | "Today" | "Emergency"
}

export const RISK_CONFIG: Record<RiskLevel, RiskConfig> = {
  green: {
    label: 'Low Risk',
    labelGu: 'ઓછું જોખમ',
    labelShort: 'GREEN',
    color: 'text-green-700',
    bg: 'bg-green-50',
    headerBg: 'from-green-600 to-emerald-500',
    badgeBg: 'bg-green-100 text-green-800',
    dotColor: '#16a34a',
    border: 'border-green-200',
    icon: '✅',
    urgency: 'Routine guidance',
  },
  yellow: {
    label: 'Moderate Risk',
    labelGu: 'મધ્યમ જોખમ',
    labelShort: 'YELLOW',
    color: 'text-amber-700',
    bg: 'bg-amber-50',
    headerBg: 'from-amber-500 to-yellow-400',
    badgeBg: 'bg-amber-100 text-amber-800',
    dotColor: '#d97706',
    border: 'border-amber-200',
    icon: '⚠️',
    urgency: 'Consult within 24–48h',
  },
  orange: {
    label: 'Elevated Risk',
    labelGu: 'વધુ જોખમ',
    labelShort: 'ORANGE',
    color: 'text-orange-700',
    bg: 'bg-orange-50',
    headerBg: 'from-orange-500 to-red-400',
    badgeBg: 'bg-orange-100 text-orange-800',
    dotColor: '#ea580c',
    border: 'border-orange-300',
    icon: '🔶',
    urgency: 'Seek care today',
  },
  red: {
    label: 'High Risk — Emergency',
    labelGu: 'ઉચ્ચ જોખમ — ઈમરજન્સી',
    labelShort: 'RED',
    color: 'text-red-700',
    bg: 'bg-red-50',
    headerBg: 'from-red-600 to-rose-600',
    badgeBg: 'bg-red-100 text-red-800',
    dotColor: '#dc2626',
    border: 'border-red-300',
    icon: '🚨',
    urgency: 'Call 108 immediately',
  },
}

export const MANDATORY_DISCLAIMER =
  '⚠️ This is a preliminary AI-assisted triage assessment, not a medical diagnosis. ' +
  'It does not replace evaluation by a qualified healthcare professional. ' +
  'Always consult a doctor or visit your nearest PHC for any health concerns.'
