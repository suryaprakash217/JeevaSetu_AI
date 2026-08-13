/**
 * Tribal dialect normalizer for Gujarat.
 * Maps common Bhili, Gamit, and Dubla vocabulary
 * to standard Gujarati equivalents for STT post-processing.
 *
 * This list is community-expandable — entries can be added via DB.
 */

export interface DialectEntry {
  source: string;       // dialect word/phrase
  target: string;       // standard Gujarati equivalent
  english: string;      // English translation (for LLM processing)
  dialect: "bhili" | "gamit" | "dubla" | "general";
}

// Static seed list — expanded at runtime from DB
const DIALECT_VOCAB: DialectEntry[] = [
  // Body parts
  { source: "माथु", target: "માથું", english: "head", dialect: "general" },
  { source: "पेट", target: "પેટ", english: "stomach/abdomen", dialect: "general" },
  { source: "छाती", target: "છાતી", english: "chest", dialect: "general" },
  // Symptoms (Bhili variants)
  { source: "तापडो", target: "તાવ", english: "fever", dialect: "bhili" },
  { source: "डोकु दुखे", target: "માથું દુઃખે છે", english: "headache", dialect: "bhili" },
  { source: "ऊलटी", target: "ઉલ્ટી", english: "vomiting", dialect: "bhili" },
  { source: "झाड़ा", target: "ઝાડા", english: "diarrhea", dialect: "bhili" },
  { source: "सास लेवामा तकलीफ", target: "શ્વાસ લેવામાં તકલીફ", english: "difficulty breathing", dialect: "bhili" },
  // Gamit dialect
  { source: "तावडी", target: "તાવ", english: "fever", dialect: "gamit" },
  { source: "पेट दुखे", target: "પેટ દુઃખે છે", english: "stomach pain", dialect: "gamit" },
  { source: "अंग दुखे", target: "શરીર દુઃખે છે", english: "body ache", dialect: "gamit" },
  // Dubla dialect
  { source: "तापलो", target: "તાવ", english: "fever", dialect: "dubla" },
  { source: "खांसी", target: "ઉધરસ", english: "cough", dialect: "dubla" },
  { source: "नसकाम", target: "નબળાઈ", english: "weakness", dialect: "dubla" },
  // Common spoken Gujarati simplifications
  { source: "दर्द", target: "દુઃખાવો", english: "pain", dialect: "general" },
  { source: "थकान", target: "થાક", english: "fatigue", dialect: "general" },
  { source: "चक्कर", target: "ચક્કર", english: "dizziness", dialect: "general" },
  { source: "बुखार", target: "તાવ", english: "fever", dialect: "general" },
];

let runtimeVocab: DialectEntry[] = [...DIALECT_VOCAB];

/** Load additional entries from database at startup */
export function loadRuntimeVocab(entries: DialectEntry[]): void {
  runtimeVocab = [...DIALECT_VOCAB, ...entries];
}

/**
 * Normalize dialect text to standard Gujarati.
 * Applied as a post-processing step after STT transcription.
 */
export function normalizeDialect(text: string): string {
  let normalized = text;
  for (const entry of runtimeVocab) {
    const regex = new RegExp(entry.source, "gi");
    normalized = normalized.replace(regex, entry.target);
  }
  return normalized;
}

/**
 * Append English translations of detected dialect terms to
 * help LLM understand context even without Gujarati training.
 */
export function enrichWithEnglish(text: string): string {
  const matched: string[] = [];
  for (const entry of runtimeVocab) {
    const regex = new RegExp(entry.source, "gi");
    if (regex.test(text)) {
      matched.push(entry.english);
    }
  }
  if (matched.length === 0) return text;
  return `${text}\n[Detected symptoms: ${matched.join(", ")}]`;
}
