import { Link } from 'react-router-dom'
import { PATIENTS, TRIAGE_SESSIONS } from '@/lib/mockData'
import { PageShell, PageHeader, SectionCard, Avatar, Disclaimer } from '@/components/ui'
import { severityBadge, fmtDate } from '@/lib/ui'
import { Phone, MessageSquare, Video, AlertTriangle, Activity, Clock, ChevronRight } from 'lucide-react'

const RED_PATIENTS = PATIENTS.filter(p => p.severity === 'red')

export default function HighRiskQueue() {
  return (
    <PageShell>
      <PageHeader title="High-Risk Queue" subtitle={`${RED_PATIENTS.length} patients require immediate attention`} />

      {/* Alert banner */}
      <div className="bg-red-600 text-white rounded-2xl p-4 flex items-center gap-3 animate-slide-up">
        <AlertTriangle className="w-6 h-6 shrink-0 animate-pulse" />
        <div>
          <p className="font-bold">{RED_PATIENTS.length} active high-risk cases</p>
          <p className="text-red-200 text-sm">Escalate to PHC immediately if unresponsive</p>
        </div>
      </div>

      {/* Patient cards */}
      <div className="space-y-4">
        {RED_PATIENTS.map((p, idx) => {
          const lastTriage = TRIAGE_SESSIONS.find(t => t.patientId === p.id)
          return (
            <div key={p.id} className="card border-l-4 border-l-red-500 overflow-hidden shadow-card-md">
              <div className="p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="relative shrink-0">
                    <Avatar name={p.name} size="lg" />
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-red-500 rounded-full border-2 border-white flex items-center justify-center">
                      <span className="text-[7px] text-white font-black">!</span>
                    </span>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-900">{p.name}</p>
                      <span className="badge-red">HIGH RISK</span>
                    </div>
                    <p className="text-sm text-slate-500">{p.gender === 'F' ? 'Female' : 'Male'}, {p.age} · {p.village}, {p.district}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {p.chronicConditions.map(c => <span key={c} className="badge-gray">{c}</span>)}
                    </div>
                  </div>
                </div>

                {/* Latest triage */}
                {lastTriage && (
                  <div className="bg-red-50 border border-red-100 rounded-xl p-3 mb-3 text-sm">
                    <div className="flex items-center gap-1.5 text-red-700 font-semibold mb-1">
                      <Activity className="w-3.5 h-3.5" />
                      Latest Triage · {fmtDate(lastTriage.createdAt)}
                    </div>
                    <p className="text-slate-700 text-xs leading-relaxed">{lastTriage.symptoms}</p>
                    {lastTriage.escalated && (
                      <span className="badge-red mt-1.5 inline-block">Escalated ↑</span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="grid grid-cols-3 gap-2">
                  <a href={`tel:${p.phone}`}
                    className="flex flex-col items-center gap-1 py-3 bg-green-50 text-green-700 rounded-xl text-xs font-medium hover:bg-green-100 transition-colors tap">
                    <Phone className="w-4 h-4" /> Call
                  </a>
                  <button className="flex flex-col items-center gap-1 py-3 bg-blue-50 text-blue-700 rounded-xl text-xs font-medium hover:bg-blue-100 transition-colors tap">
                    <Video className="w-4 h-4" /> Teleconsult
                  </button>
                  <Link to={`/asha/patient/${p.id}`}
                    className="flex flex-col items-center gap-1 py-3 bg-slate-50 text-slate-700 rounded-xl text-xs font-medium hover:bg-slate-100 transition-colors tap">
                    <ChevronRight className="w-4 h-4" /> Profile
                  </Link>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <Disclaimer />
    </PageShell>
  )
}
