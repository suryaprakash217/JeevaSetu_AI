import { useState } from 'react'
import { TELECONSULTS } from '@/lib/mockData'
import { PageShell, PageHeader, Avatar, SectionCard } from '@/components/ui'
import { severityBadge, fmtTime, SEVERITY_CONFIG } from '@/lib/ui'
import { Video, Clock, CheckCircle2, AlertCircle, ChevronRight } from 'lucide-react'

export default function TeleconsultRequests() {
  const [accepted, setAccepted] = useState<string[]>([])
  const pending = TELECONSULTS.filter(t => !accepted.includes(t.id))
  const done    = TELECONSULTS.filter(t => accepted.includes(t.id))

  return (
    <PageShell>
      <PageHeader title="Teleconsult Requests"
        subtitle={`${pending.length} pending referrals`} />

      {/* Pending */}
      <SectionCard title="Pending Referrals">
        <div className="space-y-3">
          {pending.map(tc => (
            <div key={tc.id}
              className={`rounded-2xl border-2 overflow-hidden ${tc.severity === 'red' ? 'border-red-200 bg-red-50/50' : 'border-slate-200 bg-white'}`}>
              <div className="p-4">
                <div className="flex items-start gap-3 mb-3">
                  <Avatar name={tc.patientName} />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900">{tc.patientName}</p>
                      {severityBadge(tc.severity)}
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5">{tc.reason}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Wait: {tc.waitMins}m</span>
                      <span>{tc.doctorName}</span>
                    </div>
                  </div>
                  {tc.severity === 'red' && <AlertCircle className="w-5 h-5 text-red-500 shrink-0 animate-pulse" />}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setAccepted(p => [...p, tc.id])}
                    className="flex items-center justify-center gap-2 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors tap">
                    <Video className="w-4 h-4" /> Accept & Join
                  </button>
                  <button className="py-2.5 bg-slate-100 text-slate-600 text-sm font-semibold rounded-xl hover:bg-slate-200 transition-colors tap">
                    Reschedule
                  </button>
                </div>
              </div>
            </div>
          ))}
          {pending.length === 0 && (
            <div className="py-10 text-center text-slate-400">
              <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-400" />
              <p className="font-medium text-slate-600">All requests handled</p>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Completed */}
      {done.length > 0 && (
        <SectionCard title="Completed Today">
          <div className="space-y-2">
            {done.map(tc => (
              <div key={tc.id} className="flex items-center gap-3 p-3 bg-green-50 rounded-xl">
                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-900">{tc.patientName}</p>
                  <p className="text-xs text-slate-500">{tc.doctorName}</p>
                </div>
                <span className="badge-green">Done</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </PageShell>
  )
}
