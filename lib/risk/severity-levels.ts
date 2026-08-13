export type SeverityLevel = "GREEN" | "YELLOW" | "RED";

export interface TriageResult {
  severity: SeverityLevel;
  rationale: string;
  recommendations: string[];
  disclaimer: string;
  escalationRequired: boolean;
  confidence: number; // 0–1
  source: "rule-based" | "llm" | "hybrid";
}

export interface StructuredSymptoms {
  primary: string[];         // main complaints
  associated: string[];      // associated symptoms
  duration?: string;         // how long symptoms present
  severity_reported?: string; // patient-reported severity (mild/moderate/severe)
  vital_concerns?: string[]; // any vital signs mentioned
  history?: string[];        // relevant history mentioned
}

export const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  GREEN: "#16a34a",
  YELLOW: "#ca8a04",
  RED: "#dc2626",
};

export const SEVERITY_LABELS: Record<SeverityLevel, { en: string; gu: string; hi: string }> = {
  GREEN: {
    en: "Low Risk",
    gu: "ઓછું જોખમ",
    hi: "कम जोखिम",
  },
  YELLOW: {
    en: "Moderate Risk — Monitor Closely",
    gu: "મધ્યમ જોખમ — નજીકથી નિરીક્ષણ કરો",
    hi: "मध्यम जोखिम — नज़दीकी निगरानी करें",
  },
  RED: {
    en: "High Risk — Seek Immediate Care",
    gu: "વધુ જોખમ — તાત્કાલિક સારવાર લો",
    hi: "उच्च जोखिम — तुरंत उपचार लें",
  },
};
