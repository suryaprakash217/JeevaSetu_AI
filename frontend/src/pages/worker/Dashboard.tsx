import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { Plus, Package, Bell, Clock, AlertTriangle, ChevronRight } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import { SEVERITY_COLORS } from '@/lib/utils'

export default function WorkerDashboard() {
  const { user } = useAuthStore()
  const [patients, setPatients] = useState<any[]>([])
  const [triages, setTriages] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/patients/?limit=10'), api.get('/triage/history?limit=5')])
      .then(([p, t]) => { setPatients(p.data.patients ?? p.data); setTriages(t.data.sessions ?? t.data) })
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Worker Dashboard</h1>
        <p className="text-sm text-gray-500">Welcome, {user?.name}</p>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { to: '/worker/register', icon: Plus, label: 'Register Patient', cls: 'bg-blue-600 text-white' },
          { to: '/patient', icon: Bell, label: 'New Triage', cls: 'bg-red-500 text-white' },
          { to: '/worker/inventory', icon: Package, label: 'Inventory', cls: 'bg-green-600 text-white' },
          { to: '/worker/followups', icon: Clock, label: 'Follow-ups', cls: 'bg-purple-600 text-white' },
        ].map(({ to, icon: Icon, label, cls }) => (
          <Link key={to} to={to}
            className={`flex flex-col items-center gap-2 p-4 rounded-2xl font-medium text-sm shadow-sm hover:opacity-90 transition-opacity tap-target ${cls}`}>
            <Icon className="w-7 h-7" />{label}
          </Link>
        ))}
      </div>

      {/* Recent triages */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Recent Triage Sessions</h2>
          <Link to="/patient" className="text-sm text-blue-600 hover:underline">New →</Link>
        </div>
        {loading ? <div className="py-10 text-center text-gray-400">Loading…</div> :
          triages.length === 0 ? <div className="py-10 text-center text-gray-400">No sessions yet</div> :
          <ul className="divide-y divide-gray-50">
            {triages.map((t: any) => {
              const c = SEVERITY_COLORS[t.severity as keyof typeof SEVERITY_COLORS]
              return (
                <li key={t.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50">
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${c?.badge}`}>{t.severity}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 truncate">{t.symptoms_raw}</p>
                    <p className="text-xs text-gray-400">{formatDate(t.created_at)}</p>
                  </div>
                  {t.escalation_required && <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />}
                </li>
              )
            })}
          </ul>
        }
      </div>

      {/* Patient list */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">My Patients ({patients.length})</h2>
          <Link to="/worker/register" className="text-sm text-blue-600 hover:underline"><Plus className="w-4 h-4 inline" /> Register</Link>
        </div>
        {loading ? <div className="py-10 text-center text-gray-400">Loading…</div> :
          patients.length === 0 ? <div className="py-10 text-center text-gray-400">No patients yet</div> :
          <ul className="divide-y divide-gray-50">
            {patients.map((p: any) => (
              <li key={p.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50">
                <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold text-sm shrink-0">
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800">{p.name}</p>
                  <p className="text-xs text-gray-400">{p.village}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300" />
              </li>
            ))}
          </ul>
        }
      </div>
    </div>
  )
}
