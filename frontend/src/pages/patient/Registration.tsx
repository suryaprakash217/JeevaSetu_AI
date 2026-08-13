import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageShell, Disclaimer, BackButton } from '@/components/ui'
import { User, Phone, MapPin, Calendar, ChevronRight, Check, AlertCircle } from 'lucide-react'

const STEPS = ['Personal Info', 'Location', 'Health Profile', 'Review']
const DISTRICTS = ['Tapi', 'Narmada', 'Dahod', 'Chhota Udaipur', 'Navsari', 'Bharuch', 'Surat', 'Valsad']
const CHRONIC_OPTIONS = [
  'Diabetes', 'Hypertension', 'TB (Tuberculosis)', 'Anaemia',
  'Asthma', 'Heart Disease', 'Malaria (recurrent)', 'Malnutrition',
  'Sickle Cell', 'Arthritis',
]

export default function PatientRegistration() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    name: '', nameGu: '', dob: '', gender: '', phone: '',
    village: '', district: '', languagePref: 'gu',
    chronicConditions: [] as string[],
  })
  const [submitted, setSubmitted] = useState(false)

  const up = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const toggleChronic = (c: string) =>
    setForm(f => ({
      ...f,
      chronicConditions: f.chronicConditions.includes(c)
        ? f.chronicConditions.filter(x => x !== c)
        : [...f.chronicConditions, c],
    }))

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-50 flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-sm w-full animate-slide-up">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Registered!</h2>
          <p className="text-slate-500 mb-1">Welcome, <span className="font-semibold text-slate-700">{form.name}</span></p>
          <p className="text-sm text-slate-400 mb-8">Your health profile has been created.</p>
          <Link to="/patient/dashboard" className="btn-primary w-full">Go to Dashboard →</Link>
          <Link to="/patient/triage" className="btn-secondary w-full mt-3">Start Health Check</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30">
      {/* Top bar */}
      <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <BackButton onClick={() => step > 0 ? setStep(step - 1) : navigate('/')} />
        <div>
          <p className="text-xs text-slate-400 font-medium">STEP {step + 1} OF {STEPS.length}</p>
          <p className="text-sm font-semibold text-slate-900">{STEPS[step]}</p>
        </div>
        {/* Progress */}
        <div className="ml-auto flex gap-1.5">
          {STEPS.map((_, i) => (
            <div key={i} className={`h-1.5 w-8 rounded-full transition-colors duration-300 ${i <= step ? 'bg-blue-600' : 'bg-slate-200'}`} />
          ))}
        </div>
      </div>

      <PageShell className="max-w-lg py-8">
        {/* ── Step 0: Personal Info ── */}
        {step === 0 && (
          <div className="card p-6 space-y-4 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Personal Information</h2>
              <p className="text-sm text-slate-500 mt-0.5">Help us identify you correctly</p>
            </div>

            <div>
              <label className="label">Full Name <span className="text-red-500">*</span></label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input className="input pl-10" placeholder="e.g. Ramilaben Bhuriya" value={form.name}
                  onChange={e => up('name', e.target.value)} />
              </div>
            </div>

            <div>
              <label className="label">Name in Gujarati</label>
              <input className="input font-gujarati" placeholder="ગુજરાતીમાં નામ" value={form.nameGu}
                onChange={e => up('nameGu', e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Date of Birth</label>
                <div className="relative">
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="date" className="input pl-10" value={form.dob}
                    onChange={e => up('dob', e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label">Gender <span className="text-red-500">*</span></label>
                <select className="input" value={form.gender} onChange={e => up('gender', e.target.value)}>
                  <option value="">Select</option>
                  <option value="female">Female — સ્ત્રી</option>
                  <option value="male">Male — પુરુષ</option>
                  <option value="other">Other — અન્ય</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label">Mobile Number</label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="tel" className="input pl-10" placeholder="+91 XXXXX XXXXX"
                  value={form.phone} onChange={e => up('phone', e.target.value)} />
              </div>
            </div>

            <div>
              <label className="label">Language Preference</label>
              <div className="grid grid-cols-3 gap-2">
                {[['gu', 'ગુજ', 'Gujarati'], ['hi', 'हिं', 'Hindi'], ['en', 'EN', 'English']].map(([v, short, full]) => (
                  <button key={v} type="button"
                    onClick={() => up('languagePref', v)}
                    className={`py-2.5 rounded-xl text-sm font-medium border transition-all ${form.languagePref === v ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300'}`}>
                    <div className="font-bold">{short}</div>
                    <div className="text-[10px] opacity-70">{full}</div>
                  </button>
                ))}
              </div>
            </div>

            <button className="btn-primary w-full mt-2" disabled={!form.name || !form.gender}
              onClick={() => setStep(1)}>
              Continue <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ── Step 1: Location ── */}
        {step === 1 && (
          <div className="card p-6 space-y-4 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Your Location</h2>
              <p className="text-sm text-slate-500">We'll connect you to the nearest PHC and ASHA worker</p>
            </div>

            <div>
              <label className="label">Village / Town <span className="text-red-500">*</span></label>
              <div className="relative">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input className="input pl-10" placeholder="e.g. Vagad, Nizar, Songadh"
                  value={form.village} onChange={e => up('village', e.target.value)} />
              </div>
            </div>

            <div>
              <label className="label">District <span className="text-red-500">*</span></label>
              <select className="input" value={form.district} onChange={e => up('district', e.target.value)}>
                <option value="">Select district</option>
                {DISTRICTS.map(d => <option key={d}>{d}</option>)}
              </select>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
              <p className="font-semibold mb-1">📍 Nearest PHC detected</p>
              <p>{form.district ? `PHC Vagad — ${form.district} District` : 'Select district to see nearest PHC'}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button className="btn-secondary" onClick={() => setStep(0)}>← Back</button>
              <button className="btn-primary" disabled={!form.village || !form.district}
                onClick={() => setStep(2)}>
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Health Profile ── */}
        {step === 2 && (
          <div className="card p-6 space-y-4 animate-fade-in">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Health Profile</h2>
              <p className="text-sm text-slate-500">Select any known chronic conditions (optional)</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {CHRONIC_OPTIONS.map(c => (
                <button key={c} type="button" onClick={() => toggleChronic(c)}
                  className={`px-3.5 py-2 rounded-full text-sm font-medium border transition-all tap ${form.chronicConditions.includes(c) ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'}`}>
                  {c}
                </button>
              ))}
            </div>

            {form.chronicConditions.length > 0 && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-700">
                ✓ {form.chronicConditions.length} condition(s) noted for monitoring
              </div>
            )}

            <Disclaimer text="This information helps us prioritise care and send you timely follow-up reminders." />

            <div className="grid grid-cols-2 gap-3">
              <button className="btn-secondary" onClick={() => setStep(1)}>← Back</button>
              <button className="btn-primary" onClick={() => setStep(3)}>Review →</button>
            </div>
          </div>
        )}

        {/* ── Step 3: Review ── */}
        {step === 3 && (
          <div className="space-y-4 animate-fade-in">
            <div className="card p-6">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Review & Confirm</h2>
              {[
                { label: 'Full Name', value: form.name },
                { label: 'Gujarati Name', value: form.nameGu || '—' },
                { label: 'Gender', value: form.gender },
                { label: 'Phone', value: form.phone || '—' },
                { label: 'Village', value: form.village },
                { label: 'District', value: form.district },
                { label: 'Language', value: { gu: 'ગુજરાતી', hi: 'हिन्दी', en: 'English' }[form.languagePref] || form.languagePref },
                { label: 'Chronic Conditions', value: form.chronicConditions.join(', ') || 'None' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-start gap-4 py-2.5 border-b border-slate-50 last:border-0">
                  <span className="text-sm text-slate-500 w-36 shrink-0">{label}</span>
                  <span className="text-sm font-medium text-slate-900">{value}</span>
                </div>
              ))}
            </div>

            <Disclaimer />

            <div className="grid grid-cols-2 gap-3">
              <button className="btn-secondary" onClick={() => setStep(2)}>← Edit</button>
              <button className="btn-primary" onClick={() => setSubmitted(true)}>
                <Check className="w-4 h-4" /> Confirm
              </button>
            </div>
          </div>
        )}
      </PageShell>
    </div>
  )
}
