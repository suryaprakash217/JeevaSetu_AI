import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { PHCS, ALERTS, TRIAGE_SESSIONS, DISTRICT_STATS, DAILY_TRIAGE_TREND } from '@/lib/mockData'
import { StatCard, SectionCard } from '@/components/ui'
import { severityBadge, severityDot, timeAgo } from '@/lib/ui'
import {
  Activity, AlertTriangle, Stethoscope, Package, Users,
  RefreshCw, TrendingUp, MapPin, Bell, Zap
} from 'lucide-react'

const SEV_COLORS = { green: 'bg-green-500', yellow: 'bg-amber-500', red: 'bg-red-500' }
const SEV_BAR_COLORS = { green: '#10b981', yellow: '#f59e0b', red: '#ef4444' }
const BAR_BG = { green: 'bg-green-900/30', yellow: 'bg-amber-900/30', red: 'bg-red-900/30' }

const TODAY_GREEN = TRIAGE_SESSIONS.filter(t => t.severity === 'green').length
const TODAY_YELLOW = TRIAGE_SESSIONS.filter(t => t.severity === 'yellow').length
const TODAY_RED = TRIAGE_SESSIONS.filter(t => t.severity === 'red').length
const TODAY_TOTAL = TRIAGE_SESSIONS.length

export default function CommandOverview() {
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const [pulse, setPulse] = useState(false)
  const unread = ALERTS.filter(a => !a.read).length

  // Simulate live refresh
  useEffect(() => {
    const t = setInterval(() => { setLastRefresh(new Date()); setPulse(true); setTimeout(() => setPulse(false), 600) }, 30000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Top bar */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Gujarat Healthcare Command Center</h1>
            <p className="text-slate-400 text-sm">Real-time triage monitoring · {PHCS.length} PHCs · {PHCS.filter(p => p.active).length} active</p>
          </div>
          <div className="flex items-center gap-4">
            {unread > 0 && (
              <Link to="/command/alerts"
                className="flex items-center gap-2 bg-red-600/20 border border-red-500/50 text-red-400 px-3 py-2 rounded-xl text-sm hover:bg-red-600/30 transition-colors tap">
                <Bell className="w-4 h-4 animate-pulse" /> {unread} alerts
              </Link>
            )}
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <div className={`w-2 h-2 rounded-full bg-green-500 ${pulse ? 'animate-ping' : 'animate-pulse'}`} />
              {lastRefresh.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">

        {/* KPI grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Today', value: TODAY_TOTAL, icon: Activity, color: 'text-blue-400', bg: 'bg-blue-500/10', sub: '+12 from yesterday' },
            { label: 'Red Alerts', value: TODAY_RED, icon: AlertTriangle, color: 'text-red-400', bg: 'bg-red-500/10', sub: 'Immediate attention' },
            { label: 'Moderate Risk', value: TODAY_YELLOW, icon: Zap, color: 'text-amber-400', bg: 'bg-amber-500/10', sub: 'Monitor closely' },
            { label: 'Doctors Online', value: 4, icon: Stethoscope, color: 'text-green-400', bg: 'bg-green-500/10', sub: '2 in teleconsult' },
            { label: 'Stock Alerts', value: 5, icon: Package, color: 'text-orange-400', bg: 'bg-orange-500/10', sub: '2 critical, 2 OOS' },
          ].map(s => (
            <div key={s.label} className="bg-slate-800 rounded-2xl p-5 border border-slate-700">
              <div className="flex items-center justify-between mb-3">
                <p className="text-slate-400 text-sm">{s.label}</p>
                <div className={`p-2 rounded-lg ${s.bg}`}><s.icon className={`w-4 h-4 ${s.color}`} /></div>
              </div>
              <p className="text-3xl font-black text-white">{s.value}</p>
              <p className="text-xs text-slate-500 mt-1">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Severity bar chart + live feed */}
        <div className="grid lg:grid-cols-2 gap-5">

          {/* Severity breakdown */}
          <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
            <h3 className="font-semibold text-white mb-4">Today's Severity Distribution</h3>
            <div className="space-y-4">
              {[
                { label: "Green — Low Risk",   count: TODAY_GREEN,  cls: 'bg-green-500'  },
                { label: "Yellow — Moderate",  count: TODAY_YELLOW, cls: 'bg-amber-500'  },
                { label: "Red — High Risk",    count: TODAY_RED,    cls: 'bg-red-500'    },
              ].map(({ label, count, cls }) => (
                <div key={label}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-semibold text-white">{count} ({TODAY_TOTAL > 0 ? Math.round(count / TODAY_TOTAL * 100) : 0}%)</span>
                  </div>
                  <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                    <div className={`h-full ${cls} rounded-full transition-all duration-700`}
                      style={{ width: `${TODAY_TOTAL > 0 ? (count / TODAY_TOTAL * 100) : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* 7-day mini sparklines */}
            <div className="mt-5 pt-4 border-t border-slate-700">
              <p className="text-slate-400 text-xs mb-3">7-day triage volume</p>
              <div className="flex items-end gap-1 h-12">
                {DAILY_TRIAGE_TREND.map((d, i) => {
                  const total = d.green + d.yellow + d.red
                  const maxTotal = Math.max(...DAILY_TRIAGE_TREND.map(x => x.green + x.yellow + x.red))
                  const h = Math.round((total / maxTotal) * 48)
                  return (
                    <div key={d.date} title={`${d.date}: ${total} cases`}
                      className="flex-1 flex flex-col justify-end gap-px group cursor-pointer">
                      <div style={{ height: `${Math.round(d.red / total * h)}px` }} className="bg-red-500/80 rounded-t group-hover:bg-red-400 transition-colors" />
                      <div style={{ height: `${Math.round(d.yellow / total * h)}px` }} className="bg-amber-500/80 group-hover:bg-amber-400 transition-colors" />
                      <div style={{ height: `${Math.round(d.green / total * h)}px` }} className="bg-green-500/80 group-hover:bg-green-400 transition-colors" />
                      <p className="text-[9px] text-slate-500 text-center mt-1">{d.date.slice(-2)}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Live triage feed */}
          <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-semibold text-white">Live Triage Feed</h3>
              <div className="flex items-center gap-2 text-xs text-green-400">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                LIVE
              </div>
            </div>
            <div className="divide-y divide-slate-700/50 max-h-72 overflow-y-auto no-scroll">
              {TRIAGE_SESSIONS.map(t => (
                <div key={t.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-700/50 transition-colors">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${SEV_COLORS[t.severity]} ${t.severity === 'red' ? 'animate-pulse' : ''}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-200 font-medium">{t.patientName}</p>
                    <p className="text-xs text-slate-500 truncate">{t.symptoms.substring(0, 45)}…</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] text-slate-500">{timeAgo(t.createdAt)}</p>
                    {t.escalated && <span className="text-[10px] text-red-400 font-semibold">↑ ESCALATED</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* District stats */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-700">
            <h3 className="font-semibold text-white">District Overview</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  {['District', 'Cases', 'Red', 'Yellow', 'Green', 'PHCs'].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-slate-400 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {DISTRICT_STATS.map(d => (
                  <tr key={d.district} className="hover:bg-slate-700/30 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-200">{d.district}</td>
                    <td className="px-5 py-3.5 text-white font-semibold">{d.cases}</td>
                    <td className="px-5 py-3.5"><span className="text-red-400 font-semibold">{d.red}</span></td>
                    <td className="px-5 py-3.5"><span className="text-amber-400 font-semibold">{d.yellow}</span></td>
                    <td className="px-5 py-3.5"><span className="text-green-400 font-semibold">{d.green}</span></td>
                    <td className="px-5 py-3.5 text-slate-400">{d.phcs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { to: '/command/map', label: 'Gujarat Map', icon: MapPin, color: 'from-blue-600 to-blue-700' },
            { to: '/command/risk-map', label: 'Patient Risk Map', icon: AlertTriangle, color: 'from-red-600 to-red-700' },
            { to: '/command/phc', label: 'PHC Status', icon: Stethoscope, color: 'from-green-600 to-green-700' },
            { to: '/command/analytics', label: 'Analytics', icon: TrendingUp, color: 'from-purple-600 to-purple-700' },
          ].map(({ to, label, icon: Icon, color }) => (
            <Link key={to} to={to}
              className={`bg-gradient-to-br ${color} rounded-2xl p-5 flex items-center gap-3 hover:opacity-90 transition-opacity shadow-lg tap`}>
              <Icon className="w-6 h-6 text-white/80" />
              <span className="font-semibold text-white text-sm">{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
