/**
 * JeevaSetu AI — Hackathon Demo Fixture
 *
 * All data in this file is deterministic and fictional.
 * No API calls are made during demo mode — the entire 3-minute demo
 * runs from these fixtures so it is 100% reliable regardless of
 * backend / AI provider availability.
 *
 * Patient identity, symptoms, and medical details are entirely invented
 * for demonstration purposes only.
 */

import type { SeverityLevel } from "@/lib/risk/severity-levels";

// ─── Patient ──────────────────────────────────────────────────────────────────

export const DEMO_PATIENT = {
  name:    "Ramila Ben Vasava",
  nameGu:  "રમીલા બેન વસાવા",
  age:     "36 years",
  gender:  "Female",
  village: "Ahwa, Dang district",
  chronic: ["Type 2 Diabetes"],
  ashaWorker: "Savita Rathod",
  phc: "PHC Ahwa, Dang",
};

// ─── Voice transcript (typed out character by character in demo) ───────────────

export const DEMO_TRANSCRIPT_GU =
  "મને ત્રણ દિવસથી ખૂબ તાવ છે, માથું ભારે છે, આંખ લાલ છે, અને શ્વાસ ચઢે છે. ઉલ્ટી પણ ૨ વખત થઈ. ડોક્ટરે ડાયાબિટીઝ છે એ કહ્યું છે.";

export const DEMO_TRANSCRIPT_EN =
  "I have had very high fever for three days. My head feels heavy. My eyes are red. I am having difficulty breathing. I also vomited twice. The doctor told me I have diabetes.";

// ─── Structured symptoms (extracted by AI) ────────────────────────────────────

export const DEMO_STRUCTURED_SYMPTOMS = {
  primary:           ["high fever", "difficulty breathing", "red eyes"],
  associated:        ["vomiting ×2", "heavy headache"],
  duration:          "3 days",
  severity_reported: "severe" as const,
  vital_concerns:    ["breathlessness", "high fever duration"],
  history:           ["diabetes (Type 2)"],
};

// ─── Triage result ─────────────────────────────────────────────────────────────

export const DEMO_TRIAGE_RESULT = {
  sessionId:         "demo-triage-001",
  severity:          "RED" as SeverityLevel,
  rationale:
    "Patient presents with 3-day high fever, breathlessness, red eyes, and repeated vomiting in a known diabetic. " +
    "Combination of respiratory distress with fever in a diabetic patient represents a high-risk scenario requiring urgent medical evaluation. " +
    "Possible pneumonia, dengue, or diabetic complication cannot be excluded without clinical examination.",
  recommendations: [
    "Immediate medical evaluation — do not delay.",
    "Check blood sugar level urgently — diabetes + fever = elevated risk.",
    "Monitor breathing — if laboured, call 108 ambulance.",
    "Teleconsultation with a doctor within 1 hour.",
    "Do not administer new medication without clinician review.",
    "ASHA worker should remain with patient until doctor contact established.",
  ],
  disclaimer:
    "⚠️ This is a preliminary risk indicator only and does NOT constitute a medical diagnosis. Please consult a qualified healthcare professional for any medical concerns.",
  escalationRequired: true,
  confidence:        0.93,
  source:            "hybrid" as const,
  llmProvider:       "granite",
  agentTrace: [
    {
      step: 1,
      action: "extractSymptoms",
      input: DEMO_TRANSCRIPT_GU,
      output: JSON.stringify({ primary: ["high fever", "difficulty breathing", "red eyes"] }),
      timestamp: 412,
    },
    {
      step: 2,
      action: "classifyRisk:rules",
      input: "breathing difficulty detected",
      output: JSON.stringify({ severity: "RED" }),
      timestamp: 418,
    },
    {
      step: 3,
      action: "classifyRisk:llm",
      input: "structured symptoms + diabetes history",
      output: JSON.stringify({ severity: "RED", confidence: 0.93 }),
      timestamp: 1087,
    },
    {
      step: 4,
      action: "mergeResults",
      input: "rule:RED, llm:RED",
      output: JSON.stringify({ severity: "RED", source: "hybrid" }),
      timestamp: 1089,
    },
  ],
};

// ─── Clinician summary ─────────────────────────────────────────────────────────

export const DEMO_CLINICIAN_SUMMARY = {
  patientSnapshot: {
    age:               DEMO_PATIENT.age,
    gender:            DEMO_PATIENT.gender,
    chronicConditions: DEMO_PATIENT.chronic,
    village:           DEMO_PATIENT.village,
  },
  reportedSymptoms: {
    primary:                  DEMO_STRUCTURED_SYMPTOMS.primary,
    associated:               DEMO_STRUCTURED_SYMPTOMS.associated,
    duration:                 DEMO_STRUCTURED_SYMPTOMS.duration,
    patientReportedSeverity:  DEMO_STRUCTURED_SYMPTOMS.severity_reported,
  },
  riskIndicators: [
    "Fever with breathlessness in a known diabetic — possible pneumonia or DKA.",
    "Red eyes with fever — may indicate dengue haemorrhagic fever.",
    "Vomiting in a diabetic patient raises concern for ketoacidosis.",
    "3-day duration without medical evaluation increases complication risk.",
  ],
  previousFollowUps: [
    "2024-09-15: Diabetes follow-up — HbA1c 8.2%, medication compliance reviewed.",
    "2024-06-20: General health check — BP 118/76, no acute complaints.",
  ],
  triageSummary:
    "AI triage classifies this encounter as RED (high risk) based on respiratory distress, prolonged fever, and known diabetes history. " +
    "Rule-based classifier independently flagged 'difficulty breathing' as a red-flag symptom. " +
    "Both classifiers agree — escalation required.",
  questionsForClinician: [
    "What is the patient's current blood glucose reading?",
    "Is there laboured breathing or chest wall indrawing on examination?",
    "Any haemorrhagic signs — bleeding gums, petechiae, rash?",
    "When was the last dose of diabetes medication taken?",
    "Is there dysuria or flank pain suggesting a urinary source of infection?",
  ],
  disclaimer:
    "⚠️ This summary was automatically generated from patient-reported symptoms and AI triage data. " +
    "It is informational only. The clinician is solely responsible for all medical decisions, diagnoses, and treatment plans. " +
    "This summary does NOT constitute a diagnosis.",
};

// ─── Consultation booking ──────────────────────────────────────────────────────

export const DEMO_CONSULTATION = {
  id:            "demo-consult-001",
  queuePosition: 1,
  priority:      "EMERGENCY" as const,
  doctor:        "Dr. Mehul Patel",
  specialization: "General Medicine",
  phc:           "PHC Ahwa, Dang",
  scheduledAt:   new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 min from now
};

// ─── Follow-up ─────────────────────────────────────────────────────────────────

export const DEMO_FOLLOWUP = {
  id:       "demo-followup-001",
  dueDate:  new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days
  channel:  "whatsapp" as const,
  messageGu:
    "રમીલા બેન, આપની ૩ દિવસ પછી ફૉllow-up ની તારીખ છે. કૃપા કરીને ASHA સવિતા ત્રૈૉ ને ફોન કરો અથવા PHC અhwa ની મુ ala quet કરો.",
  messageEn:
    "Ramila Ben, your follow-up is due in 3 days. Please contact ASHA Savita Rathod or visit PHC Ahwa.",
};

// ─── Agent timeline steps ──────────────────────────────────────────────────────
// Each step has a label, sub-label, duration (ms until marked complete), and description

export interface DemoAgentStep {
  id:          string;
  agent:       string;           // agent name label
  action:      string;           // short action verb
  description: string;           // one-line detail
  durationMs:  number;           // how long the spinner shows
  output?:     string;           // what was produced
  emoji:       string;
}

export const DEMO_AGENT_STEPS: DemoAgentStep[] = [
  {
    id:          "voice",
    agent:       "VOICE AGENT",
    action:      "Transcribing Gujarati speech",
    description: "Converting patient audio → Gujarati text via Speech-to-Text",
    durationMs:  1800,
    output:      "Transcript received (48 chars in Gujarati)",
    emoji:       "🎤",
  },
  {
    id:          "extract",
    agent:       "TRIAGE AGENT",
    action:      "Extracting structured symptoms",
    description: "IBM Granite parsing multilingual symptom text → structured JSON",
    durationMs:  1400,
    output:      "3 primary · 2 associated · duration: 3 days · history: diabetes",
    emoji:       "🧠",
  },
  {
    id:          "rules",
    agent:       "SEVERITY AGENT",
    action:      "Rule-based red-flag check",
    description: "WHO-aligned red-flag patterns — 'difficulty breathing' flagged",
    durationMs:  900,
    output:      "RED flag: breathing difficulty + fever in known diabetic",
    emoji:       "🛡️",
  },
  {
    id:          "llm",
    agent:       "SEVERITY AGENT",
    action:      "AI risk classification (IBM Granite)",
    description: "Granite classifying full clinical context → severity + rationale",
    durationMs:  1600,
    output:      "Severity: RED · Confidence: 93% · Escalation: required",
    emoji:       "⚡",
  },
  {
    id:          "merge",
    agent:       "TRIAGE AGENT",
    action:      "Conservative merge — higher severity wins",
    description: "Rule: RED · AI: RED → merged result: RED (hybrid)",
    durationMs:  600,
    output:      "Final: RED · source: hybrid · escalationRequired: true",
    emoji:       "🔀",
  },
  {
    id:          "teleconsult",
    agent:       "TELECONSULT AGENT",
    action:      "Booking EMERGENCY consultation",
    description: "Priority EMERGENCY auto-derived from RED triage — queue position #1",
    durationMs:  1100,
    output:      "Dr. Mehul Patel · PHC Ahwa · Queue #1 · ETA 15 min",
    emoji:       "📱",
  },
  {
    id:          "asha",
    agent:       "ASHA AGENT",
    action:      "Notifying ASHA worker",
    description: "Savita Rathod alerted — patient summary and action items dispatched",
    durationMs:  800,
    output:      "ASHA Savita Rathod notified · Escalation flag active",
    emoji:       "👩‍⚕️",
  },
  {
    id:          "followup",
    agent:       "FOLLOW-UP AGENT",
    action:      "Scheduling 3-day follow-up",
    description: "WhatsApp reminder in Gujarati scheduled for Ramila Ben",
    durationMs:  700,
    output:      "Follow-up: " + new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + " · WhatsApp · Gujarati",
    emoji:       "📅",
  },
];

// Total demo duration (sum of all agent steps + UI transitions)
export const DEMO_TOTAL_MS = DEMO_AGENT_STEPS.reduce((s, a) => s + a.durationMs, 0) + 4000;
