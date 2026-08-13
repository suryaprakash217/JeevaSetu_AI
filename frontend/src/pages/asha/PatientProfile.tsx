import { useParams, useNavigate, Link } from 'react-router-dom'
import { PATIENTS, TRIAGE_SESSIONS, FOLLOWUPS } from '@/lib/mockData'
import { PageShell, SectionCard, Avatar, Disclaimer, BackButton } from '@/components/ui'
import { severityBadge, fmtDate, SEVERITY_CONFIG } from '@/lib/ui'
import { Phone, Video, Calendar, Activity, Heart, MapPin, ChevronRight } from 'lucide-react'

export default function PatientProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const patient = PATIENTS.find(p => p.id === id) ?? PATIENTS[0]
  const triages = TRIAGE_SESSIONS.filter(t => t.patientId === patient.id)
  const followups = FOLLOWUPS.filter(f => f.patientId === patient.id)
  const sev = SEVERITY_CONFIG[patient.severity]

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Header */}
      <div className={`${sev.headerBg} px-4 pt-6 pb-14 text-white`}>
        <div className="max-w-2xl mx-auto">
          <BackButton onClick={() => navigate(-1)} label="Patient List" />
          <div className="flex items-center gap-4 mt-4">
            <Avatar name={patient.name} size="lg" />
            <div>
              <h1 className="text-2xl font-bold">{patient.name}</h1>
              <p className="text-white/80 text-sm font-gujarati">{patient.nameGu}</p>
              <p className="text-white/70 text-xs mt-0.5">{patient.gender === 'F' ? 'Female' : 'Male'}, {patient.age} yrs · {patient.village}</p>
            </div>
            <div className="ml-auto">
              {severityBadge(patient.severity)}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 -mt-8 pb-8 space-y-4">
        {/* Quick actions */}
        <div className="card p-4 grid grid-cols-3 gap-3">
          <a href={`tel:${patient.phone}`}
            className="flex flex-col items-center gap-1.5 py-3 bg-green-50 text-green-700 rounded-xl text-xs font-semibold tap hover:bg-green-100 transition-colors">
            <Phone className="w-5 h-5" /> Call
          </a>
          <button className="flex flex-col items-center gap-1.5 py-3 bg-blue-50 text-blue-700 rounded-xl text-xs font-semibold tap hover:bg-blue-100 transition-colors">
            <Video className="w-5 h-5" /> Teleconsult
          </button>
          <Link to="/patient/triage"
            className="flex flex-col items-center gap-1.5 py-3 bg-purple-50 text-purple-700 rounded-xl text-xs font-semibold tap hover:bg-purple-100 transition-colors">
            <Activity className="w-5 h-5" /> Triage
          </Link>
        </div>

        {/* Patient info */}
        <SectionCard title="Patient Information">
          <div className="grid grid-cols-2 gap-4 text-sm">
            {[
              { label: 'Phone', value: patient.phone },
              { label: 'Village', value: patient.village },
              { label: 'District', value: patient.district },
              { label: 'Language', value: ({ gu: 'ગુજરાતી', hi: 'हिन्दी', en: 'English' } as Record<string, string>)[(patient as any).languagePref] },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="text-slate-400 text-xs">{label}</p>
                <p className="font-medium text-slate-900 mt-0.5">{value || '—'}</p>
              </div>
            ))}
          </div>
          {patient.chronicConditions.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-400 mb-2">Chronic Conditions</p>
              <div className="flex flex-wrap gap-2">
                {patient.chronicConditions.map(c => <span key={c} className="badge-blue">{c}</span>)}
              </div>
            </div>
          )}
        </SectionCard>

        {/* Triage history */}
        <SectionCard title="Triage History" subtitle={`${triages.length} sessions`}>
          {triages.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No triage sessions yet</p>
          ) : (
            <div className="space-y-3">
              {triages.map(t => (
                <div key={t.id} className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-xl ${SEVERITY_CONFIG[t.severity].bg} flex items-center justify-center shrink-0`}>
                    <Activity className={`w-4 h-4 ${SEVERITY_CONFIG[t.severity].text}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-500">{fmtDate(t.createdAt)} · {t.aiProvider}</p>
                    <p className="text-sm text-slate-700 leading-relaxed mt-0.5">{t.symptoms}</p>
                  </div>
                  {severityBadge(t.severity)}
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Follow-ups */}
        <SectionCard title="Follow-up Schedule">
          {followups.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No follow-ups scheduled</p>
          ) : (
            <div className="space-y-2">
              {followups.map(f => (
                <div key={f.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                  <Calendar className="w-4 h-4 text-purple-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900">{f.condition}</p>
                    <p className="text-xs text-slate-400">Due {fmtDate(f.dueDate)}</p>
                  </div>
                  <span className={`badge-${f.status === 'completed' ? 'green' : 'yellow'}`}>
                    {f.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <Disclaimer />
      </div>
    </div>
  )
}
