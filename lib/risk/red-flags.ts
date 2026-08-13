/**
 * Red-flag symptom list for immediate escalation.
 * These are pattern matches on structured symptom strings.
 * Source: WHO-aligned primary care red flags, adapted for rural Gujarat context.
 *
 * IMPORTANT: This file is a triage aid, NOT a diagnostic tool.
 */

export interface RedFlagRule {
  id: string;
  patterns: RegExp[];    // symptom text patterns
  rationale: string;     // why this is a red flag
  action: string;        // recommended immediate action
}

export const RED_FLAG_RULES: RedFlagRule[] = [
  // Cardiac
  {
    id: "chest-pain-radiating",
    patterns: [/chest\s*pain/i, /radiating.*arm/i, /jaw\s*pain.*chest/i, /chest.*pressure/i],
    rationale: "Chest pain radiating to arm or jaw may indicate a cardiac emergency.",
    action: "Seek emergency medical care immediately. Call 108.",
  },
  // Respiratory
  {
    id: "breathing-difficulty",
    patterns: [/difficulty\s*breath/i, /can't\s*breath/i, /cannot\s*breath/i, /breathless/i, /shortness\s*of\s*breath/i, /dyspnea/i],
    rationale: "Severe breathing difficulty requires immediate assessment.",
    action: "Seek emergency medical care immediately. Call 108.",
  },
  // Neurological
  {
    id: "altered-consciousness",
    patterns: [/unconscious/i, /fainted/i, /fitting/i, /seizure/i, /convuls/i, /not\s*responding/i],
    rationale: "Altered consciousness or seizures are neurological emergencies.",
    action: "Call 108 immediately. Place in recovery position.",
  },
  {
    id: "sudden-weakness",
    patterns: [/sudden\s*weakness/i, /face\s*drooping/i, /arm\s*weakness/i, /slurred\s*speech/i, /sudden\s*severe\s*headache/i],
    rationale: "Sudden neurological symptoms may indicate stroke.",
    action: "FAST assessment. Call 108 immediately.",
  },
  // Hemorrhage
  {
    id: "heavy-bleeding",
    patterns: [/heavy\s*bleeding/i, /blood\s*in\s*stool/i, /blood\s*in\s*urine/i, /vomiting\s*blood/i, /coughing\s*blood/i, /hemoptysis/i],
    rationale: "Significant hemorrhage requires urgent evaluation.",
    action: "Seek emergency medical care. Apply pressure to wounds.",
  },
  // Pediatric
  {
    id: "child-high-fever",
    patterns: [/child.*fever.*104/i, /baby.*fever/i, /infant.*vomit/i, /child.*not\s*eating/i, /baby.*cry/i],
    rationale: "Fever in infants and young children requires prompt evaluation.",
    action: "Visit PHC or nearest healthcare facility promptly.",
  },
  // Maternal
  {
    id: "pregnancy-emergency",
    patterns: [/pregnant.*bleed/i, /bleed.*pregnant/i, /labor\s*pain/i, /contractions/i, /water\s*broke/i],
    rationale: "Obstetric emergency — bleeding or labour requires immediate care.",
    action: "Contact ASHA worker or go to PHC/hospital immediately.",
  },
  // Sepsis indicators
  {
    id: "sepsis-indicators",
    patterns: [/high\s*fever.*confusion/i, /fever.*rapid\s*heart/i, /wound.*infected.*fever/i],
    rationale: "Fever with confusion or rapid heart rate may indicate sepsis.",
    action: "Seek emergency medical care immediately.",
  },
  // Dehydration (common in Gujarat heat)
  {
    id: "severe-dehydration",
    patterns: [/not\s*passing\s*urine/i, /no\s*urine/i, /severe.*diarrhea.*vomit/i, /sunken\s*eyes.*child/i],
    rationale: "Severe dehydration, especially in children, is a medical emergency.",
    action: "ORS immediately. Visit PHC without delay.",
  },
  // Snake/animal bite
  {
    id: "envenomation",
    patterns: [/snake\s*bite/i, /scorpion\s*sting/i, /dog\s*bite/i, /animal\s*bite/i],
    rationale: "Envenomation or animal bites require immediate medical treatment.",
    action: "Go to nearest PHC or hospital immediately. Do not apply tourniquet.",
  },
];

/**
 * Returns matching red-flag rules for given symptom text.
 * Checks both primary and associated symptoms.
 */
export function checkRedFlags(symptomText: string): RedFlagRule[] {
  const matched: RedFlagRule[] = [];
  const lowerText = symptomText.toLowerCase();

  for (const rule of RED_FLAG_RULES) {
    const isMatch = rule.patterns.some((pattern) => pattern.test(lowerText));
    if (isMatch) {
      matched.push(rule);
    }
  }

  return matched;
}

/** Moderate-risk symptom patterns (YELLOW flags) */
export const YELLOW_FLAG_PATTERNS: RegExp[] = [
  /high\s*fever/i,
  /fever.*3\s*days/i,
  /persistent\s*cough/i,
  /chest\s*tightness/i,
  /abdominal\s*pain/i,
  /vomiting/i,
  /diarrhea/i,
  /blood\s*sugar/i,
  /diabetes.*uncontrolled/i,
  /hypertension/i,
  /blood\s*pressure.*high/i,
  /swollen.*feet/i,
  /body\s*ache.*fever/i,
  /rash.*fever/i,
  /joint\s*pain/i,
];
