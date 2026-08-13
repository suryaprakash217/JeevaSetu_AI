import { useState } from 'react'
import { ALERTS, PHCS } from '@/lib/mockData'
import { severityDot } from '@/lib/ui'
import { Bell, AlertTriangle, Package, Activity, CheckCircle2 } from 'lucide-react'
import type { Severity } from '@/lib/mockData'

const TYPE_ICONS: Record<string, React.ElementType> = {
  cardiac: Activity, stroke: AlertTriangle, stock: Package, tb: Activity, malaria: AlertTriangle,
}

export default function HighRiskAlerts() {
  const [dismissed, setDismissed] = useState<string[]>([])
  const active = ALERTS.filter(a => !dismissed.includes(a.id))
  const unread = active.filter(a => !a.read).length

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <Bell className="w-5 h-5 text-slate-400" />
          <div>
            <h1 className="text-xl font-bold">High-Risk Alerts</h1>
            <p className="text-slate-400 text-sm">{unread} unread · {active.length} active</p>
          </div>
          {unread > 0 && (
            <div className="ml-auto flex items-center gap-2 bg-red-500/20 border border-red-500/50 px-3 py-1.5 rounded-full">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              <span className="text-red-400 text-sm font-semibold">{unread} unread</span>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6 space-y-3">
        {active.map(alert => {
          const phc = PHCS.find(p => p.id === alert.phcId)
          const Icon = TYPE_ICONS[alert.type] ?? Bell
          return (
            <div key={alert.id}
              className={`bg-slate-800 rounded-2xl border overflow-hidden transition-all ${!alert.read && !dismissed.includes(alert.id) ? 'border-slate-600' : 'border-slate-700/50 opacity-70'} ${alert.severity === 'red' ? 'border-l-4 border-l-red-500' : 'border-l-4 border-l-amber-500'}`}>
              <div className="p-5">
                <div className="flex items-start gap-4">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${alert.severity === 'red' ? 'bg-red-500/20' : 'bg-amber-500/20'}`}>
                    <Icon className={`w-5 h-5 ${alert.severity === 'red' ? 'text-red-400' : 'text-amber-400'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="font-bold text-white">{alert.title}</p>
                      {alert.severity === 'red' && <span className="badge-red text-[10px] animate-pulse">URGENT</span>}
                      {!alert.read && !dismissed.includes(alert.id) && <span className="w-2 h-2 bg-blue-500 rounded-full" />}
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{alert.body}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                      <span>{alert.time}</span>
                      {phc && <span>{phc.name} · {phc.district}</span>}
                    </div>
                  </div>
                  <button onClick={() => setDismissed(p => [...p, alert.id])}
                    className="p-2 hover:bg-slate-700 rounded-lg transition-colors text-slate-500 hover:text-slate-300 tap shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {active.length === 0 && (
          <div className="bg-slate-800 rounded-2xl border border-slate-700 p-12 text-center">
            <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
            <p className="font-bold text-white text-lg">All alerts dismissed</p>
            <p className="text-slate-400 text-sm">No active alerts at this time.</p>
          </div>
        )}
      </div>
    </div>
  )
}
