import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ASHA_WORKERS, PATIENTS, TRIAGE_SESSIONS, FOLLOWUPS, ALERTS } from '@/lib/mockData'
import { PageShell, StatCard, SectionCard, Avatar } from '@/components/ui'
import { severityBadge, severityDot, fmtDate, timeAgo, SEVERITY_CONFIG } from '@/lib/ui'
import { Users, AlertTriangle, Calendar, Package, Activity, Plus, ChevronRight, Bell } from 'lucide-react'

const ASHA = ASHA_WORKERS[0]

export default function AshaWorkerDashboard() {
  const [unread] = useState(ALERTS.filter(a => !a.read).length)
  const myPatients = PATIENTS.filter(p => p.ashaId === ASHA.id)
  const redPatients = myPatients.filter(p => p.severity === 'red')
  const myFollowups = FOLLOWUPS.filter(f => f.ashaId === ASHA.id && f.status === 'pending')
  const recentTriages = TRIAGE_SESSIONS.filter(t => myPatients.some(p => p.id === t.patientId)).slice(0, 4)

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* ── Hero ── */}
      <div className="bg-gradient-to-r from-indigo-700 to-blue-600 text-white px-4 pt-6 pb-16">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={ASHA.name} size="lg" />
            <div>
              <p className="text-indigo-200 text-xs">ASHA Worker</p>
              <h1 className="text-xl font-bold">{ASHA.name}</h1>
              <p className="text-indigo-200 text-xs">{ASHA.village}, {ASHA.district}</p>
            </div>
          </div>
          <div className="relative">
            <Link to="/asha/alerts" className="bg-white/20 hover:bg-white/30 p-3 rounded-xl transition-colors tap block">
              <Bell className="w-5 h-5" />
            </Link>
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unread}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 -mt-10 pb-8 space-y-5">
        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="My Patients" value={myPatients.length} icon={Users} color="text-blue-600" bg="bg-blue-50"
            sub={`${ASHA.district}`} />
          <StatCard label="High Risk" value={redPatients.length} icon={AlertTriangle} color="text-red-600" bg="bg-red-50"
            sub="Immediate attention" />
          <StatCard label="Follow-ups Due" value={myFollowups.length} icon={Calendar} color="text-purple-600" bg="bg-purple-50"
            sub="Today's reminders" />
          <StatCard label="Pending Sync" value={0} icon={Activity} color="text-green-600" bg="bg-green-50"
            sub="All synced ✓" />
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { to: '/asha/register', icon: Plus, label: 'Register Patient', cls: 'bg-blue-600 text-white' },
            { to: '/asha/followup', icon: Calendar, label: 'Follow-ups', cls: 'bg-white border border-slate-200 text-slate-700' },
            { to: '/asha/inventory', icon: Package, label: 'Medicines', cls: 'bg-white border border-slate-200 text-slate-700' },
          ].map(({ to, icon: Icon, label, cls }) => (
            <Link key={to} to={to}
              className={`flex flex-col items-center gap-2 p-4 rounded-2xl font-medium text-xs shadow-sm hover:shadow tap ${cls}`}>
              <Icon className="w-6 h-6" />{label}
            </Link>
          ))}
        </div>

        {/* High-risk alert strip */}
        {redPatients.length > 0 && (
          <div className="card border-l-4 border-l-red-500 p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-red-500" />
              <span className="font-semibold text-slate-900 text-sm">High-Risk Patients Require Attention</span>
              <Link to="/asha/high-risk" className="ml-auto text-xs text-blue-600 hover:underline">View all →</Link>
            </div>
            <div className="space-y-2.5">
              {redPatients.map(p => (
                <Link key={p.id} to={`/asha/patient/${p.id}`}
                  className="flex items-center gap-3 hover:bg-red-50 rounded-xl p-2.5 -mx-2.5 transition-colors">
                  <Avatar name={p.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.village} · {p.chronicConditions.join(', ')}</p>
                  </div>
                  {severityDot('red')}
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Recent triages */}
        <SectionCard title="Recent Triage Sessions" subtitle="Last 4 hours"
          action={<Link to="/patient/triage" className="text-xs text-blue-600 font-medium">New triage →</Link>}>
          <div className="space-y-3">
            {recentTriages.map(t => (
              <div key={t.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${SEVERITY_CONFIG[t.severity].bg}`}>
                  {severityDot(t.severity, 'w-2.5 h-2.5')}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900">{t.patientName}</p>
                  <p className="text-xs text-slate-500 truncate">{t.symptoms.substring(0, 50)}…</p>
                </div>
                <div className="text-right shrink-0">
                  {severityBadge(t.severity)}
                  <p className="text-[10px] text-slate-400 mt-1">{timeAgo(t.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
