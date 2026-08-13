import { Link } from 'react-router-dom'
import { PageShell, PageHeader, SectionCard } from '@/components/ui'
import { fmtDate } from '@/lib/ui'
import { Calendar, Video, Clock, CheckCircle2, ArrowLeft, FileText } from 'lucide-react'

const APPOINTMENTS = [
  {
    id: 'apt-1', doctor: 'Dr. Mihir Shah', spec: 'General Physician',
    date: '2024-06-21T14:00:00Z', type: 'video', status: 'upcoming', reason: 'Fever follow-up',
    notes: 'Please take temperature before the call.',
  },
  {
    id: 'apt-2', doctor: 'Dr. Priya Patel', spec: 'Internal Medicine',
    date: '2024-06-18T11:00:00Z', type: 'phone', status: 'completed', reason: 'Diabetes review',
    notes: 'Metformin dosage increased to 1000mg. HbA1c test ordered.',
  },
  {
    id: 'apt-3', doctor: 'Dr. Rekha Joshi', spec: 'Paediatrician',
    date: '2024-06-15T10:30:00Z', type: 'video', status: 'completed', reason: 'Child vaccination',
    notes: 'All vaccinations up to date. Next due in 3 months.',
  },
]

const STATUS_CONFIG = {
  upcoming:  { cls: 'badge-blue',   label: 'Upcoming' },
  completed: { cls: 'badge-green',  label: 'Completed' },
  cancelled: { cls: 'badge-gray',   label: 'Cancelled' },
}

export default function AppointmentStatus() {
  return (
    <PageShell className="max-w-lg">
      <PageHeader
        title="Appointments"
        subtitle="Your consultation history"
        action={<Link to="/patient/teleconsult" className="btn-primary text-sm py-2 px-4"><Calendar className="w-4 h-4" /> Book</Link>}
      />

      {/* Next appointment highlight */}
      {APPOINTMENTS.filter(a => a.status === 'upcoming').map(apt => (
        <div key={apt.id} className="bg-gradient-to-r from-blue-600 to-indigo-500 rounded-2xl p-5 text-white shadow-lg">
          <p className="text-blue-200 text-xs font-semibold uppercase mb-2">Next Appointment</p>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold">{apt.doctor}</h3>
              <p className="text-blue-200 text-sm">{apt.spec}</p>
              <div className="flex items-center gap-2 mt-2 text-sm">
                <Calendar className="w-4 h-4 text-blue-300" />
                <span>{fmtDate(apt.date)}</span>
                <Clock className="w-4 h-4 text-blue-300 ml-1" />
                <span>{new Date(apt.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <p className="text-blue-200 text-xs mt-1">{apt.reason}</p>
            </div>
            <div className="bg-white/20 rounded-xl p-3">
              <Video className="w-6 h-6" />
            </div>
          </div>
          <Link to="/patient/teleconsult"
            className="mt-4 w-full bg-white text-blue-600 font-bold py-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-blue-50 transition-colors tap">
            <Video className="w-4 h-4" /> Join Video Call
          </Link>
          {apt.notes && (
            <p className="text-xs text-blue-200 mt-3 flex items-start gap-1.5">
              <span className="mt-0.5">💡</span> {apt.notes}
            </p>
          )}
        </div>
      ))}

      {/* Past appointments */}
      <SectionCard title="History">
        <div className="space-y-3">
          {APPOINTMENTS.filter(a => a.status !== 'upcoming').map(apt => {
            const st = STATUS_CONFIG[apt.status as keyof typeof STATUS_CONFIG]
            return (
              <div key={apt.id} className="flex gap-4 p-4 bg-slate-50 rounded-xl">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${apt.type === 'video' ? 'bg-blue-100' : 'bg-green-100'}`}>
                  {apt.type === 'video' ? <Video className="w-5 h-5 text-blue-600" /> : <Calendar className="w-5 h-5 text-green-600" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-900 text-sm">{apt.doctor}</p>
                    <span className={st.cls}>{st.label}</span>
                  </div>
                  <p className="text-xs text-slate-500">{apt.reason} · {fmtDate(apt.date)}</p>
                  {apt.notes && (
                    <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 bg-white rounded-lg p-2 border border-slate-100">
                      <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      {apt.notes}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </SectionCard>
    </PageShell>
  )
}
