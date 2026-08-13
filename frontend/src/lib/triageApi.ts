/**
 * Triage API client.
 *
 * Calls POST /api/v1/triage/ when backend is available.
 * Falls back to a deterministic local mock for hackathon demos / offline use.
 *
 * The mock runs the same 4-level rule logic as the backend classifier,
 * so demo flows show realistic risk levels without a running server.
 */

import type { TriageResultSchema, RiskLevel } from './triageTypes'
import { MANDATORY_DISCLAIMER } from './triageTypes'

// ── Local rule-based mock classifier ─────────────────────────────────────────

interface MockRule {
  patterns: RegExp[]
  risk_level: RiskLevel
  warning_signs: string[]
  rationale: string
  recommended_action: string
  recommendations: string[]
}

const MOCK_RULES: MockRule[] = [
  // RED
  {
    patterns: [/chest\s*pain/i, /radiating.*arm/i, /jaw.*pain/i, /can'?t\s*breath/i, /breathless/i, /shortness\s*of\s*breath/i],
    risk_level: 'red',
    warning_signs: ['Chest pain / breathing difficulty'],
    rationale: 'Chest pain or severe breathing difficulty detected — possible cardiac or respiratory emergency.',
    recommended_action: 'Call 108 immediately.',
    recommendations: [
      'Call 108 immediately.',
      'Sit upright — do not walk.',
      'Notify your ASHA worker.',
      'Do not eat or drink anything until assessed by a doctor.',
    ],
  },
  {
    patterns: [/unconscious/i, /seizure/i, /convuls/i, /fitting/i, /faint/i, /collapse/i],
    risk_level: 'red',
    warning_signs: ['Loss of consciousness / seizure'],
    rationale: 'Loss of consciousness or seizures are neurological emergencies.',
    recommended_action: 'Call 108 immediately.',
    recommendations: [
      'Call 108 immediately.',
      'Place in recovery position.',
      'Do not give food or water.',
      'Stay with the patient until help arrives.',
    ],
  },
  {
    patterns: [/face\s*droop/i, /slurred\s*speech/i, /sudden.*weakness/i, /sudden.*severe.*headache/i],
    risk_level: 'red',
    warning_signs: ['Stroke signs (FAST)'],
    rationale: 'Sudden neurological symptoms match stroke warning signs (FAST).',
    recommended_action: 'Call 108. Note the time symptoms started.',
    recommendations: [
      'Call 108 immediately.',
      'FAST: Face drooping, Arm weakness, Speech difficulty, Time to call.',
      'Note exact time symptoms started.',
      'Do not give food, water, or medication.',
    ],
  },
  {
    patterns: [/snake\s*bite/i, /scorpion\s*sting/i, /vomit.*blood/i, /cough.*blood/i, /blood.*stool/i],
    risk_level: 'red',
    warning_signs: ['Haemorrhage / envenomation'],
    rationale: 'Bleeding or envenomation detected — requires immediate emergency care.',
    recommended_action: 'Go to nearest PHC/hospital immediately.',
    recommendations: [
      'Go to nearest PHC or hospital immediately.',
      'Do not apply tourniquet for snake bite.',
      'Keep bitten limb immobile below heart level.',
      'Call 108 if transport unavailable.',
    ],
  },
  // ORANGE
  {
    patterns: [/fever.*[3-9]\s*day/i, /high.*fever.*[3-9]/i, /temperature.*39/i, /temperature.*40/i, /temperature.*41/i],
    risk_level: 'orange',
    warning_signs: ['High fever > 3 days'],
    rationale: 'Persistent high fever for more than 3 days may indicate dengue, typhoid, or malaria.',
    recommended_action: 'Visit PHC today for evaluation and blood tests.',
    recommendations: [
      'Visit PHC today — malaria RDT and blood tests recommended.',
      'Stay well hydrated with ORS and clean water.',
      'Do not take aspirin if dengue is suspected.',
      'Monitor temperature every 4 hours.',
      'Return immediately if breathing becomes difficult.',
    ],
  },
  {
    patterns: [/confused/i, /disoriented/i, /very\s*drowsy/i, /not\s*waking/i, /altered.*conscious/i],
    risk_level: 'orange',
    warning_signs: ['Altered mental status'],
    rationale: 'Altered mental status or excessive drowsiness requires prompt medical assessment.',
    recommended_action: 'Seek medical evaluation today.',
    recommendations: [
      'Seek medical evaluation today — do not delay.',
      'Contact your ASHA worker for immediate help.',
      'Do not leave patient alone.',
    ],
  },
  {
    patterns: [/blood\s*sugar.*high/i, /diabetes.*uncontrolled/i, /insulin.*miss/i, /hyperglycemi/i],
    risk_level: 'orange',
    warning_signs: ['Uncontrolled blood glucose'],
    rationale: 'Poorly controlled blood sugar can lead to serious complications.',
    recommended_action: 'Check blood sugar and visit PHC today.',
    recommendations: [
      'Check blood sugar levels immediately.',
      'Visit PHC today for medication review.',
      'Stay hydrated — drink water, not sugary drinks.',
      'Contact your ASHA worker.',
    ],
  },
  // YELLOW
  {
    patterns: [/high\s*fever/i, /fever.*[1-2]\s*day/i, /persistent\s*cough/i, /abdominal\s*pain/i, /vomiting/i, /diarrhea/i, /diarrhoea/i, /rash.*fever/i, /joint.*pain.*fever/i, /malaria/i, /yellow.*eyes/i, /jaundice/i],
    risk_level: 'yellow',
    warning_signs: [],
    rationale: 'Moderate symptoms detected that warrant professional evaluation within 24–48 hours.',
    recommended_action: 'Visit your ASHA worker or nearest PHC within 24 hours.',
    recommendations: [
      'Visit your ASHA worker or nearest PHC within 24 hours.',
      'Stay well hydrated with clean water and ORS.',
      'Monitor your temperature and symptoms.',
      'Do not self-medicate without guidance.',
      'Return sooner if symptoms worsen.',
    ],
  },
]

function runMockClassifier(text: string): MockRule | null {
  for (const rule of MOCK_RULES) {
    if (rule.patterns.some(p => p.test(text))) return rule
  }
  return null
}

function extractSymptomsFast(text: string): string[] {
  const known = [
    'fever', 'cough', 'headache', 'chest pain', 'vomiting', 'diarrhoea',
    'diarrhea', 'weakness', 'body ache', 'breathlessness', 'rash',
    'abdominal pain', 'dizziness', 'fatigue', 'nausea',
  ]
  return known.filter(s => text.toLowerCase().includes(s))
}

function extractDuration(text: string): string | null {
  const m = text.match(/(\d+)\s*(day|week|hour|month)/i)
  if (m) return `${m[1]} ${m[2]}${parseInt(m[1]) > 1 ? 's' : ''}`
  return null
}

// ── API call with mock fallback ───────────────────────────────────────────────

export async function submitTriage(
  symptomsRaw: string,
  locale: string = 'gu',
  token: string | null = null,
  includTrace: boolean = false,
): Promise<TriageResultSchema> {
  // Try real API first
  if (token && token !== 'demo-token-patient' && !token.startsWith('demo-')) {
    try {
      const res = await fetch('/api/v1/triage/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          symptoms_raw: symptomsRaw,
          locale,
          include_trace: includTrace,
          patient_id: null,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        return data as TriageResultSchema
      }
    } catch {
      // Network error — fall through to mock
    }
  }

  // Mock response — deterministic, realistic
  await new Promise(r => setTimeout(r, 1200 + Math.random() * 800))

  const rule = runMockClassifier(symptomsRaw)
  const symptoms = extractSymptomsFast(symptomsRaw)
  const duration = extractDuration(symptomsRaw)

  if (rule) {
    return {
      session_id: `mock-${Date.now()}`,
      risk_level: rule.risk_level,
      symptoms: symptoms.length ? symptoms : [symptomsRaw.split(' ').slice(0, 3).join(' ')],
      duration,
      warning_signs: rule.warning_signs,
      recommended_action: rule.recommended_action,
      recommendations: rule.recommendations,
      reasoning: [rule.rationale, 'Assessed by rule-based classifier (offline mode).'],
      requires_human_review: rule.risk_level !== 'green',
      escalation_required: rule.risk_level === 'red',
      disclaimer: MANDATORY_DISCLAIMER,
      confidence: rule.risk_level === 'red' ? 0.92 : rule.risk_level === 'orange' ? 0.80 : 0.75,
      source: 'rule_based',
      ai_provider: 'mock_offline',
      symptoms_structured: {
        primary: symptoms.slice(0, 3),
        associated: symptoms.slice(3),
        duration,
        severity_reported: rule.risk_level === 'red' ? 'severe' : rule.risk_level === 'orange' ? 'moderate' : 'mild',
        vital_concerns: [],
        warning_signs: rule.warning_signs,
        history: [],
        age: null,
        sex: null,
        language_detected: locale === 'gu' ? 'gu' : locale === 'hi' ? 'hi' : 'en',
      },
      agent_trace: [
        { step: 1, action: 'extract_symptoms', input: symptomsRaw, observation: `symptoms=${symptoms.join(', ')}`, elapsed_ms: 0 },
        { step: 2, action: 'rule_based_classify', input: symptomsRaw, observation: `risk_level=${rule.risk_level}`, elapsed_ms: 12 },
      ],
      created_at: new Date().toISOString(),
    }
  }

  // GREEN
  return {
    session_id: `mock-${Date.now()}`,
    risk_level: 'green',
    symptoms: symptoms.length ? symptoms : ['mild discomfort'],
    duration,
    warning_signs: [],
    recommended_action: 'Rest, stay hydrated, and monitor your condition.',
    recommendations: [
      'Rest and stay well-hydrated.',
      'Monitor symptoms over the next 48 hours.',
      'Visit an ASHA worker or PHC if symptoms worsen or persist beyond 3 days.',
    ],
    reasoning: ['No high-risk symptoms identified. Symptoms appear mild.', 'Rule-based classifier: green (offline mode).'],
    requires_human_review: false,
    escalation_required: false,
    disclaimer: MANDATORY_DISCLAIMER,
    confidence: 0.70,
    source: 'rule_based',
    ai_provider: 'mock_offline',
    symptoms_structured: {
      primary: symptoms.slice(0, 2),
      associated: [],
      duration,
      severity_reported: 'mild',
      vital_concerns: [],
      warning_signs: [],
      history: [],
      age: null,
      sex: null,
      language_detected: locale,
    },
    agent_trace: [
      { step: 1, action: 'extract_symptoms', input: symptomsRaw, observation: `symptoms=${symptoms.join(', ') || 'none'}`, elapsed_ms: 0 },
      { step: 2, action: 'rule_based_classify', input: symptomsRaw, observation: 'risk_level=green', elapsed_ms: 8 },
    ],
    created_at: new Date().toISOString(),
  }
}
