import { Link } from 'react-router-dom'
import { PageShell, StatCard, SectionCard, Avatar, Disclaimer } from '@/components/ui'
import { severityBadge, fmtDate, SEVERITY_CONFIG } from '@/lib/ui'
import { PATIENTS, TRIAGE_SESSIONS, FOLLOWUPS } from '@/lib/mockData'
import { Mic, Phone, AlertTriangle, Calendar, ChevronRight, Heart, Activity, Clock } from 'lucide-react'

const PATIENT = PATIENTS[0] // Ramilaben — demo patient
const RECENT = TRIAGE_SESSIONS.slice(0, 3)
const MY_FOLLOWUPS = FOLLOWUPS.slice(0, 2)

export default function PatientDashboard() {
  const sev = SEVERITY_CONFIG[PATIENT.severity]

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* ── Hero strip ── */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 pt-6 pb-20">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Avatar name={PATIENT.name} size="lg" />
              <div>
                <p className="text-blue-200 text-xs">Good morning</p>
                <h1 className="text-xl font-bold">{PATIENT.name}</h1>
                <p className="text-blue-200 text-xs font-gujarati">{PATIENT.nameGu}</p>
              </div>
            </div>
            <Link to="/patient/emergency"
              className="flex items-center gap-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-bold px-3 py-2 rounded-full transition-colors tap">
              <AlertTriangle className="w-3.5 h-3.5" /> Emergency
            </Link>
          </div>

          {/* Current risk status */}
          <div className={`bg-white/15 backdrop-blur rounded-2xl p-4 border border-white/20`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-200 text-xs mb-1">Your Current Status</p>
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${sev.dot} ${PATIENT.severity === 'red' ? 'animate-pulse' : ''}`} />
                  <p className="text-white text-lg font-bold">{sev.label}</p>
                </div>
                <p className="text-blue-200 text-xs mt-1">Last check: {fmtDate(PATIENT.lastVisit)}</p>
              </div>
              <Link to="/patient/triage"
                className="flex flex-col items-center bg-white/20 hover:bg-white/30 rounded-xl px-4 py-3 transition-colors tap">
                <Mic className="w-6 h-6 mb-1" />
                <span className="text-xs font-semibold">New Check</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ── Content overlapping hero ── */}
      <div className="max-w-2xl mx-auto px-4 -mt-12 pb-8 space-y-5">

        {/* Quick actions */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { to: '/patient/triage', icon: Mic, label: 'Check Symptoms', color: 'bg-blue-600 text-white', iconCls: '' },
            { to: '/patient/teleconsult', icon: Phone, label: 'See Doctor', color: 'bg-white text-slate-700 border border-slate-200', iconCls: 'text-green-600' },
            { to: '/patient/followup', icon: Calendar, label: 'Follow-up', color: 'bg-white text-slate-700 border border-slate-200', iconCls: 'text-purple-600' },
          ].map(({ to, icon: Icon, label, color, iconCls }) => (
            <Link key={to} to={to}
              className={`flex flex-col items-center gap-2 p-4 rounded-2xl font-medium text-xs shadow-sm hover:shadow tap ${color}`}>
              <Icon className={`w-6 h-6 ${iconCls}`} />
              <span className="text-center leading-tight">{label}</span>
            </Link>
          ))}
        </div>

        {/* Chronic conditions */}
        {PATIENT.chronicConditions.length > 0 && (
          <div className="card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Heart className="w-4 h-4 text-rose-500" />
              <span className="text-sm font-semibold text-slate-900">Chronic Conditions</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {PATIENT.chronicConditions.map(c => (
                <span key={c} className="badge-blue">{c}</span>
              ))}
            </div>
          </div>
        )}

        {/* Upcoming follow-ups */}
        {MY_FOLLOWUPS.length > 0 && (
          <SectionCard
            title="Upcoming Follow-ups"
            action={<Link to="/patient/followup" className="text-xs text-blue-600 font-medium hover:underline">View all</Link>}>
            <div className="space-y-3">
              {MY_FOLLOWUPS.map(f => (
                <div key={f.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                  <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${f.priority === 'high' ? 'bg-red-500' : 'bg-amber-500'}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">{f.condition}</p>
                    <p className="text-xs text-slate-400">Due {fmtDate(f.dueDate)}</p>
                  </div>
                  <Clock className="w-4 h-4 text-slate-300" />
                </div>
              ))}
            </div>
          </SectionCard>
        )}

        {/* Recent triages */}
        <SectionCard
          title="Recent Health Checks"
          action={<Link to="/patient/triage" className="text-xs text-blue-600 font-medium">New check →</Link>}>
          <div className="space-y-3">
            {RECENT.map(t => (
              <div key={t.id} className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-xl ${SEVERITY_CONFIG[t.severity].bg} flex items-center justify-center shrink-0`}>
                  <Activity className={`w-4 h-4 ${SEVERITY_CONFIG[t.severity].text}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-700 truncate">{t.symptoms}</p>
                  <p className="text-xs text-slate-400">{fmtDate(t.createdAt)}</p>
                </div>
                {severityBadge(t.severity)}
              </div>
            ))}
          </div>
        </SectionCard>

        <Disclaimer />
      </div>
    </div>
  )
}
