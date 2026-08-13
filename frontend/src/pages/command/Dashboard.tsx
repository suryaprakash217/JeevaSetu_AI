import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { Activity, AlertTriangle, Stethoscope, Package, RefreshCw, Loader2, Users } from 'lucide-react'

interface Stats {
  total_today: number
  severity_breakdown: Record<string, number>
  stock_alerts: number
  pending_followups: number
  available_doctors: number
}

function StatCard({ icon: Icon, label, value, color, sub }: { icon: React.ElementType; label: string; value: number | string; color: string; sub?: string }) {
  return (
    <div className="bg-slate-800 rounded-2xl p-5 border border-slate-700">
      <div className="flex items-center justify-between mb-3">
        <p className="text-slate-400 text-sm">{label}</p>
        <div className={`p-2 rounded-lg ${color}`}><Icon className="w-4 h-4 text-white" /></div>
      </div>
      <p className="text-3xl font-bold text-white">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  )
}

export default function CommandCenter() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [triages, setTriages] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const [s, t] = await Promise.all([api.get('/command/stats'), api.get('/command/recent-triages?limit=10')])
      setStats(s.data)
      setTriages(t.data)
    } finally { setLoading(false) }
  }

  useEffect(() => { load(); const i = setInterval(load, 60000); return () => clearInterval(i) }, [])

  const SEV_COLORS: Record<string, string> = { green: 'bg-green-500', yellow: 'bg-yellow-500', red: 'bg-red-500' }

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Healthcare Command Center</h1>
            <p className="text-slate-400 text-sm">Real-time triage monitoring — Gujarat</p>
          </div>
          <button onClick={load} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm transition-colors tap-target">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {loading && !stats ? (
          <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-blue-400" /></div>
        ) : stats ? (
          <>
            {/* KPI grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard icon={Activity} label="Cases Today" value={stats.total_today} color="bg-blue-600" />
              <StatCard icon={AlertTriangle} label="Red Alerts" value={stats.severity_breakdown.red ?? 0} color="bg-red-600" sub="Immediate attention" />
              <StatCard icon={Stethoscope} label="Doctors Available" value={stats.available_doctors} color="bg-green-600" />
              <StatCard icon={Package} label="Stock Alerts" value={stats.stock_alerts} color="bg-orange-600" sub="Low/critical/OOS" />
            </div>

            {/* Severity breakdown bars */}
            <div className="bg-slate-800 rounded-2xl border border-slate-700 p-5">
              <h3 className="text-white font-semibold mb-4">Today's Severity Distribution</h3>
              <div className="space-y-3">
                {(['green', 'yellow', 'red'] as const).map((s) => {
                  const count = stats.severity_breakdown[s] ?? 0
                  const pct = stats.total_today > 0 ? Math.round((count / stats.total_today) * 100) : 0
                  return (
                    <div key={s} className="flex items-center gap-3">
                      <span className="w-16 text-xs text-slate-400 capitalize">{s}</span>
                      <div className="flex-1 h-4 bg-slate-700 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${SEV_COLORS[s]}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-12 text-right text-sm text-slate-300">{count} ({pct}%)</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Recent triages */}
            <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700">
                <h3 className="text-white font-semibold">Recent Triage Sessions</h3>
              </div>
              {triages.length === 0 ? (
                <div className="py-10 text-center text-slate-400">No sessions yet</div>
              ) : (
                <ul className="divide-y divide-slate-700/50">
                  {triages.map((t: any) => (
                    <li key={t.id} className="flex items-center gap-4 px-5 py-3">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${SEV_COLORS[t.severity]}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-300 truncate">{t.symptoms_raw}</p>
                        <p className="text-xs text-slate-500">{t.ai_provider} · {new Date(t.created_at).toLocaleTimeString('en-IN')}</p>
                      </div>
                      {t.escalation_required && <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
