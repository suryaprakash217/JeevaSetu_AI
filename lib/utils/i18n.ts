import en from "@/public/locales/en.json";
import gu from "@/public/locales/gu.json";
import hi from "@/public/locales/hi.json";

export type Locale = "en" | "gu" | "hi";

const locales: Record<Locale, Record<string, unknown>> = { en, gu, hi };

/**
 * Get a translated string by dot-separated key path.
 * Falls back to English, then returns the key itself.
 */
export function t(key: string, locale: Locale = "gu", vars?: Record<string, string>): string {
  const keys = key.split(".");
  let value: unknown = locales[locale] ?? locales.en;

  for (const k of keys) {
    if (typeof value === "object" && value !== null) {
      value = (value as Record<string, unknown>)[k];
    } else {
      value = undefined;
      break;
    }
  }

  // Fallback to English
  if (typeof value !== "string") {
    value = locales.en;
    for (const k of keys) {
      if (typeof value === "object" && value !== null) {
        value = (value as Record<string, unknown>)[k];
      } else {
        value = key; // Last resort: return the key
        break;
      }
    }
  }

  let result = typeof value === "string" ? value : key;

  // Simple variable interpolation: {{varName}}
  if (vars) {
    for (const [varKey, varValue] of Object.entries(vars)) {
      result = result.replace(new RegExp(`{{${varKey}}}`, "g"), varValue);
    }
  }

  return result;
}

/** Get full locale object */
export function getLocale(locale: Locale) {
  return locales[locale] ?? locales.en;
}

export const SUPPORTED_LOCALES: { value: Locale; label: string; nativeLabel: string }[] = [
  { value: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી" },
  { value: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { value: "en", label: "English", nativeLabel: "English" },
];

/** The hard-coded disclaimer — never LLM-generated */
export const TRIAGE_DISCLAIMER = {
  en: "⚠️ This is a preliminary risk indicator only and does NOT constitute a medical diagnosis. Please consult a qualified healthcare professional for any medical concerns.",
  gu: "⚠️ આ માત્ર પ્રારંભિક જોખમ સૂચક છે અને તે તબીબી નિદાન નથી. કૃપા કરીને કોઈ પણ તબીબી ચિંતા માટે લાયક આરોગ્ય વ્યાવસાયિકની સલાહ લો.",
  hi: "⚠️ यह केवल प्रारंभिक जोखिम संकेतक है और चिकित्सा निदान नहीं है। किसी भी स्वास्थ्य संबंधी चिंता के लिए कृपया किसी योग्य स्वास्थ्य पेशेवर से परामर्श करें।",
};
