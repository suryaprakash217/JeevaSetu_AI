import { DAILY_TRIAGE_TREND, DISTRICT_STATS, TRIAGE_SESSIONS, PATIENTS, INVENTORY } from '@/lib/mockData'
import { SectionCard } from '@/components/ui'
import { TrendingUp, TrendingDown, Activity, Users, Package, AlertTriangle } from 'lucide-react'

const SEV_COLOR = { green: '#10b981', yellow: '#f59e0b', red: '#ef4444' }
const maxDay = Math.max(...DAILY_TRIAGE_TREND.map(d => d.green + d.yellow + d.red))

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div className="flex-1 bg-slate-700 rounded-full overflow-hidden h-1.5">
      <div className="h-full rounded-full" style={{ width: `${Math.round(value / max * 100)}%`, background: color }} />
    </div>
  )
}

export default function Analytics() {
  const redPct = Math.round(TRIAGE_SESSIONS.filter(t => t.severity === 'red').length / TRIAGE_SESSIONS.length * 100)
  const escalatedPct = Math.round(TRIAGE_SESSIONS.filter(t => t.escalated).length / TRIAGE_SESSIONS.length * 100)
  const ibmPct = Math.round(TRIAGE_SESSIONS.filter(t => t.aiProvider === 'ibm_granite').length / TRIAGE_SESSIONS.length * 100)
  const stockAlerts = INVENTORY.filter(i => ['critical', 'out_of_stock'].includes(i.status)).length

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="border-b border-slate-800 px-6 py-4">
        <h1 className="text-xl font-bold">Analytics Dashboard</h1>
        <p className="text-slate-400 text-sm">JeevaSetu AI platform insights · Last 7 days</p>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-6">
        {/* Key metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Triages', value: TRIAGE_SESSIONS.length, icon: Activity, change: +18, color: 'text-blue-400', bg: 'bg-blue-500/10' },
            { label: 'High Risk Rate', value: `${redPct}%`, icon: AlertTriangle, change: -3, color: 'text-red-400', bg: 'bg-red-500/10' },
            { label: 'Patients Active', value: PATIENTS.length, icon: Users, change: +5, color: 'text-green-400', bg: 'bg-green-500/10' },
            { label: 'Stock Alerts', value: stockAlerts, icon: Package, change: +2, color: 'text-orange-400', bg: 'bg-orange-500/10' },
          ].map(({ label, value, icon: Icon, change, color, bg }) => (
            <div key={label} className="bg-slate-800 rounded-2xl p-5 border border-slate-700">
              <div className="flex items-center justify-between mb-3">
                <p className="text-slate-400 text-sm">{label}</p>
                <div className={`p-2 rounded-lg ${bg}`}><Icon className={`w-4 h-4 ${color}`} /></div>
              </div>
              <p className="text-3xl font-black text-white">{value}</p>
              <div className="flex items-center gap-1 mt-1">
                {change > 0
                  ? <TrendingUp className="w-3.5 h-3.5 text-green-400" />
                  : <TrendingDown className="w-3.5 h-3.5 text-red-400" />}
                <span className={`text-xs font-medium ${change > 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {change > 0 ? '+' : ''}{change}% vs last week
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* 7-day bar chart */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6">
          <h3 className="font-semibold text-white mb-6">Daily Triage Volume — 7 Days</h3>
          <div className="flex items-end gap-2 h-40">
            {DAILY_TRIAGE_TREND.map((d, i) => {
              const total = d.green + d.yellow + d.red
              const scale = total / maxDay
              return (
                <div key={d.date} className="flex-1 flex flex-col justify-end items-center gap-0.5 group">
                  <p className="text-xs text-slate-500 mb-1 opacity-0 group-hover:opacity-100 transition-opacity">{total}</p>
                  <div className="w-full flex flex-col gap-px"
                    style={{ height: `${Math.round(scale * 140)}px` }}>
                    <div className="flex-none" style={{ height: `${Math.round(d.red / total * 100)}%`, background: '#ef4444', borderRadius: '4px 4px 0 0' }} />
                    <div className="flex-none" style={{ height: `${Math.round(d.yellow / total * 100)}%`, background: '#f59e0b' }} />
                    <div className="flex-none" style={{ height: `${Math.round(d.green / total * 100)}%`, background: '#10b981', borderRadius: '0 0 4px 4px' }} />
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">{d.date}</p>
                </div>
              )
            })}
          </div>
          {/* Legend */}
          <div className="flex gap-5 mt-4 justify-center">
            {(['red', 'yellow', 'green'] as const).map(s => (
              <div key={s} className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="w-3 h-3 rounded" style={{ background: SEV_COLOR[s] }} />
                {s === 'red' ? 'High Risk' : s === 'yellow' ? 'Moderate' : 'Low Risk'}
              </div>
            ))}
          </div>
        </div>

        {/* District breakdown */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6">
          <h3 className="font-semibold text-white mb-4">District Breakdown</h3>
          <div className="space-y-4">
            {DISTRICT_STATS.map(d => (
              <div key={d.district}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-slate-300 font-medium">{d.district}</span>
                  <span className="text-slate-400 text-sm">{d.cases} cases</span>
                </div>
                <div className="flex gap-1 h-3 rounded-full overflow-hidden">
                  <div style={{ width: `${d.red / d.cases * 100}%`, background: '#ef4444' }} />
                  <div style={{ width: `${d.yellow / d.cases * 100}%`, background: '#f59e0b' }} />
                  <div style={{ width: `${d.green / d.cases * 100}%`, background: '#10b981' }} />
                </div>
                <div className="flex gap-4 mt-1.5 text-xs text-slate-500">
                  <span className="text-red-400">{d.red} red</span>
                  <span className="text-amber-400">{d.yellow} yellow</span>
                  <span className="text-green-400">{d.green} green</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI performance */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6">
          <h3 className="font-semibold text-white mb-4">IBM Granite AI Performance</h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            {[
              { label: 'AI-assisted triages', value: `${ibmPct}%`, sub: `${TRIAGE_SESSIONS.length} total` },
              { label: 'Escalation accuracy', value: `${escalatedPct}%`, sub: 'Escalated cases' },
              { label: 'Avg. response time', value: '1.4s', sub: 'Granite latency' },
            ].map(({ label, value, sub }) => (
              <div key={label} className="bg-slate-700/50 rounded-xl p-4">
                <p className="text-2xl font-black text-blue-400">{value}</p>
                <p className="text-slate-300 text-sm mt-1">{label}</p>
                <p className="text-slate-500 text-xs mt-0.5">{sub}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 text-center mt-4">
            ⚠️ AI provides preliminary triage only — all results include mandatory disclaimers
          </p>
        </div>
      </div>
    </div>
  )
}
