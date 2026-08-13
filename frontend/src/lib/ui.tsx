import type { Severity } from '@/lib/mockData'

// ── Severity utilities ────────────────────────────────────────────────────────
export const SEVERITY_CONFIG = {
  green: {
    label: 'Low Risk',      labelGu: 'ઓછું જોખમ',    labelHi: 'कम जोखिम',
    bg: 'bg-green-50',      border: 'border-green-200',  text: 'text-green-700',
    headerBg: 'bg-green-600', dot: 'bg-green-500',
    badge: 'badge-green',   icon: '✓',
  },
  yellow: {
    label: 'Moderate Risk', labelGu: 'મધ્યમ જોખમ',  labelHi: 'मध्यम जोखिम',
    bg: 'bg-amber-50',      border: 'border-amber-200',  text: 'text-amber-700',
    headerBg: 'bg-amber-500', dot: 'bg-amber-500',
    badge: 'badge-yellow',  icon: '!',
  },
  red: {
    label: 'High Risk',     labelGu: 'વધુ જોખમ',     labelHi: 'उच्च जोखिम',
    bg: 'bg-red-50',        border: 'border-red-200',    text: 'text-red-700',
    headerBg: 'bg-red-600', dot: 'bg-red-500',
    badge: 'badge-red',     icon: '!!',
  },
}

export function severityBadge(s: Severity) {
  return <span className={SEVERITY_CONFIG[s].badge}>{SEVERITY_CONFIG[s].label}</span>
}

export function severityDot(s: Severity, size = 'w-2.5 h-2.5') {
  return (
    <span className={`${SEVERITY_CONFIG[s].dot} ${size} rounded-full inline-block ${s === 'red' ? 'animate-pulse' : ''}`} />
  )
}

// ── Format helpers ────────────────────────────────────────────────────────────
export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
}
export function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ago`
}
export function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
}
