import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageShell, PageHeader, SectionCard, Avatar } from '@/components/ui'
import { PATIENTS, FOLLOWUPS } from '@/lib/mockData'
import { fmtDate } from '@/lib/ui'
import { CheckCircle2, Clock, AlertTriangle, MessageSquare, Phone, ChevronRight } from 'lucide-react'

type FStatus = 'all' | 'pending' | 'completed'

export default function PatientFollowup() {
  const [filter, setFilter] = useState<FStatus>('pending')
  const shown = filter === 'all' ? FOLLOWUPS : FOLLOWUPS.filter(f => f.status === filter)
  const pendingCount = FOLLOWUPS.filter(f => f.status === 'pending').length

  return (
    <PageShell className="max-w-lg">
      <PageHeader
        title="Follow-up Care"
        subtitle="Reminders for your chronic conditions"
      />

      {/* Summary banner */}
      {pendingCount > 0 && (
        <div className="bg-gradient-to-r from-amber-500 to-orange-400 rounded-2xl p-4 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-8 h-8 shrink-0" />
            <div>
              <p className="font-bold">{pendingCount} follow-up{pendingCount > 1 ? 's' : ''} due</p>
              <p className="text-orange-100 text-sm">Please contact your ASHA worker or visit PHC</p>
            </div>
          </div>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2">
        {(['all', 'pending', 'completed'] as FStatus[]).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all capitalize tap ${filter === f ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300'}`}>
            {f}
          </button>
        ))}
      </div>

      {/* Follow-up list */}
      <div className="space-y-3">
        {shown.map(f => {
          const patient = PATIENTS.find(p => p.id === f.patientId)
          const isHigh = f.priority === 'high'
          return (
            <div key={f.id}
              className={`card p-4 border-l-4 ${isHigh ? 'border-l-red-500' : f.priority === 'medium' ? 'border-l-amber-400' : 'border-l-green-400'}`}>
              <div className="flex items-start gap-3">
                <Avatar name={f.patientName} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <p className="font-semibold text-slate-900 text-sm">{f.patientName}</p>
                    {f.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                    ) : (
                      <span className={`badge-${isHigh ? 'red' : 'yellow'} text-[10px]`}>
                        {isHigh ? 'HIGH' : 'MEDIUM'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-blue-600 font-medium">{f.condition}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-xs text-slate-400">Due {fmtDate(f.dueDate)}</span>
                  </div>
                </div>
                {f.status === 'pending' && (
                  <div className="flex gap-1.5">
                    <button className="p-2 bg-green-50 rounded-xl hover:bg-green-100 transition-colors tap">
                      <Phone className="w-4 h-4 text-green-600" />
                    </button>
                    <button className="p-2 bg-blue-50 rounded-xl hover:bg-blue-100 transition-colors tap">
                      <MessageSquare className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                )}
              </div>
              {patient?.village && (
                <p className="text-xs text-slate-400 mt-2 ml-9">📍 {patient.village}, {patient.district}</p>
              )}
            </div>
          )
        })}
      </div>

      {/* ASHA contact section */}
      <SectionCard title="Your ASHA Worker">
        <div className="flex items-center gap-4">
          <Avatar name="Savitaben Tadvi" size="lg" />
          <div className="flex-1">
            <p className="font-semibold text-slate-900">Savitaben Tadvi</p>
            <p className="text-sm text-slate-500">Vagad Village, Tapi</p>
            <p className="text-xs text-green-600 mt-0.5">● Available now</p>
          </div>
          <a href="tel:+917601334455" className="btn-primary text-sm py-2 px-4">
            <Phone className="w-4 h-4" /> Call
          </a>
        </div>
      </SectionCard>
    </PageShell>
  )
}
