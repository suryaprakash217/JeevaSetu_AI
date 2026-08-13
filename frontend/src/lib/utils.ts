import { clsx, type ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]) {
  return inputs.filter(Boolean).join(' ')
}

export function formatDate(d: string | Date, locale = 'en-IN') {
  return new Date(d).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatTime(d: string | Date, locale = 'en-IN') {
  return new Date(d).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
}

export const SEVERITY_COLORS = {
  green:  { bg: 'bg-green-50',  border: 'border-green-300',  text: 'text-green-800',  badge: 'bg-green-100 text-green-800' },
  yellow: { bg: 'bg-yellow-50', border: 'border-yellow-300', text: 'text-yellow-800', badge: 'bg-yellow-100 text-yellow-800' },
  red:    { bg: 'bg-red-50',    border: 'border-red-300',    text: 'text-red-800',    badge: 'bg-red-100 text-red-800' },
}

export const SEVERITY_LABELS: Record<string, Record<string, string>> = {
  green:  { en: 'Low Risk',      gu: 'ઓછું જોખમ',    hi: 'कम जोखिम' },
  yellow: { en: 'Moderate Risk', gu: 'મધ્યમ જોખમ',  hi: 'मध्यम जोखिम' },
  red:    { en: 'High Risk',     gu: 'વધુ જોખમ',     hi: 'उच्च जोखिम' },
}
