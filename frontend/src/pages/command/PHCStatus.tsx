import { PHCS } from '@/lib/mockData'
import { Link } from 'react-router-dom'
import { MapPin, Users, Stethoscope, AlertTriangle, CheckCircle2, XCircle, ChevronRight } from 'lucide-react'

export default function PHCStatus() {
  const active = PHCS.filter(p => p.active)
  const offline = PHCS.filter(p => !p.active)

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="border-b border-slate-800 px-6 py-4">
        <h1 className="text-xl font-bold">PHC Status Dashboard</h1>
        <p className="text-slate-400 text-sm">{active.length} active · {offline.length} offline</p>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Active PHCs', value: active.length, color: 'text-green-400' },
            { label: 'Offline PHCs', value: offline.length, color: 'text-red-400' },
            { label: 'Total Alerts', value: PHCS.reduce((s, p) => s + p.alertCount, 0), color: 'text-amber-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-slate-800 rounded-2xl p-5 border border-slate-700 text-center">
              <p className={`text-3xl font-black ${color}`}>{value}</p>
              <p className="text-slate-400 text-sm mt-1">{label}</p>
            </div>
          ))}
        </div>

        {/* PHC Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PHCS.map(phc => (
            <div key={phc.id}
              className={`bg-slate-800 rounded-2xl border overflow-hidden hover:border-slate-600 transition-colors ${phc.alertCount > 3 ? 'border-red-500/50' : phc.active ? 'border-slate-700' : 'border-slate-700 opacity-70'}`}>
              {/* Status bar */}
              <div className={`h-1 ${phc.alertCount > 3 ? 'bg-red-500' : phc.alertCount > 0 ? 'bg-amber-500' : 'bg-green-500'}`} />

              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-bold text-white">{phc.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3 h-3 text-slate-500" />
                      <p className="text-xs text-slate-400">{phc.district}</p>
                    </div>
                  </div>
                  {phc.active
                    ? <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                    : <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                  }
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Stethoscope className="w-3.5 h-3.5 text-slate-500" />
                    {phc.doctors} doctor{phc.doctors !== 1 ? 's' : ''}
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    {phc.nurses} nurses
                  </div>
                </div>

                {phc.alertCount > 0 && (
                  <div className={`mt-3 flex items-center gap-2 px-3 py-2 rounded-xl text-sm ${phc.alertCount > 3 ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {phc.alertCount} active alert{phc.alertCount !== 1 ? 's' : ''}
                  </div>
                )}

                {!phc.active && (
                  <div className="mt-3 px-3 py-2 bg-slate-700 rounded-xl text-xs text-slate-400 text-center">
                    PHC currently offline
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
