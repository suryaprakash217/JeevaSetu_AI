import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// ── Page shell ────────────────────────────────────────────────────────────────
export function PageShell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('max-w-5xl mx-auto px-4 py-6 space-y-6 animate-slide-up', className)}>
      {children}
    </div>
  )
}

// ── Page header ───────────────────────────────────────────────────────────────
export function PageHeader({
  title, subtitle, action,
}: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────────────
export function StatCard({
  label, value, sub, icon: Icon, color = 'text-blue-600', bg = 'bg-blue-50', trend,
}: {
  label: string; value: string | number; sub?: string
  icon?: React.ElementType; color?: string; bg?: string; trend?: { value: number; up: boolean }
}) {
  return (
    <div className="stat-card">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {Icon && (
          <div className={cn('p-2 rounded-lg', bg)}>
            <Icon className={cn('w-4 h-4', color)} />
          </div>
        )}
      </div>
      <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
      {(sub || trend) && (
        <div className="flex items-center gap-2 mt-0.5">
          {trend && (
            <span className={cn('text-xs font-medium', trend.up ? 'text-green-600' : 'text-red-500')}>
              {trend.up ? '↑' : '↓'} {Math.abs(trend.value)}%
            </span>
          )}
          {sub && <p className="text-xs text-slate-400">{sub}</p>}
        </div>
      )}
    </div>
  )
}

// ── Section card ──────────────────────────────────────────────────────────────
export function SectionCard({
  title, subtitle, action, children, className = '',
}: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('card overflow-hidden', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            {title && <h2 className="font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  )
}

// ── Avatar ────────────────────────────────────────────────────────────────────
const AVATAR_COLORS = [
  'bg-blue-100 text-blue-700', 'bg-purple-100 text-purple-700',
  'bg-green-100 text-green-700', 'bg-orange-100 text-orange-700',
  'bg-pink-100 text-pink-700', 'bg-teal-100 text-teal-700',
]
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const color = AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]
  const sz = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-12 h-12 text-base' }[size]
  const init = name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
  return (
    <div className={cn('rounded-full flex items-center justify-center font-semibold shrink-0', color, sz)}>
      {init}
    </div>
  )
}

// ── Empty state ───────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, body }: { icon?: React.ElementType; title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
      {Icon && <Icon className="w-10 h-10 text-slate-300" />}
      <p className="font-medium text-slate-600">{title}</p>
      {body && <p className="text-sm text-slate-400 max-w-xs">{body}</p>}
    </div>
  )
}

// ── Disclaimer ────────────────────────────────────────────────────────────────
export function Disclaimer({ text }: { text?: string }) {
  return (
    <div className="disclaimer" role="alert">
      <span className="text-base leading-none shrink-0 mt-0.5">⚠️</span>
      <p>{text ?? '⚠️ This is a preliminary risk indicator only. This does NOT constitute a medical diagnosis. Please consult a qualified healthcare professional.'}</p>
    </div>
  )
}

// ── Chip/tab bar ──────────────────────────────────────────────────────────────
export function TabBar<T extends string>({
  tabs, value, onChange,
}: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scroll pb-0.5">
      {tabs.map(t => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            'shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all duration-150 tap',
            value === t.value
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300'
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={cn('ml-1.5 text-xs', value === t.value ? 'opacity-80' : 'text-slate-400')}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

// ── Progress bar ─────────────────────────────────────────────────────────────
export function ProgressBar({ value, max, color = 'bg-blue-500', className = '' }: {
  value: number; max: number; color?: string; className?: string
}) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  return (
    <div className={cn('h-2 bg-slate-100 rounded-full overflow-hidden', className)}>
      <div className={cn('h-full rounded-full transition-all duration-500', color)} style={{ width: `${pct}%` }} />
    </div>
  )
}

// ── Loading spinner ───────────────────────────────────────────────────────────
export function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sz = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }[size]
  return (
    <div className={cn('border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin', sz)} />
  )
}

// ── Back button ───────────────────────────────────────────────────────────────
export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="btn-ghost -ml-2 text-slate-500">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
      </svg>
      {label}
    </button>
  )
}
