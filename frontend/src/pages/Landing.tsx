import { Link } from 'react-router-dom'

const STATS = [
  { value: '2.3M+', label: 'Rural patients reached' },
  { value: '847',   label: 'ASHA workers connected' },
  { value: '156',   label: 'PHCs covered' },
  { value: '94%',   label: 'Triage accuracy' },
]

const FEATURES = [
  {
    icon: '🎙️',
    title: 'Voice-first in Gujarati',
    body: 'Speak your symptoms naturally in Gujarati, Hindi, or tribal dialects. No literacy required.',
  },
  {
    icon: '🤖',
    title: 'IBM Granite AI Triage',
    body: 'Clinical-grade AI analyses symptoms instantly and flags emergencies before they escalate.',
  },
  {
    icon: '👨‍⚕️',
    title: 'Connect to a Doctor',
    body: 'Video or phone consultation with a qualified doctor, dispatched within minutes.',
  },
  {
    icon: '📍',
    title: 'Nearest PHC & ASHA',
    body: 'Locate your nearest Primary Health Centre and ASHA worker on a live map.',
  },
  {
    icon: '🔔',
    title: 'Follow-up Reminders',
    body: 'Automatic reminders for chronic condition management — in your language.',
  },
  {
    icon: '📶',
    title: 'Works Offline',
    body: 'Critical triage and emergency guidance works even without an internet connection.',
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white overflow-hidden">

      {/* ── Nav ── */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-lg border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">J</span>
            </div>
            <span className="font-bold text-slate-900 text-lg tracking-tight">JeevaSetu AI</span>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">Sign in</Link>
            <Link to="/patient/register" className="btn-primary text-sm py-2 px-4">Get Started</Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="pt-32 pb-20 px-5 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-indigo-50 -z-10" />
        <div className="absolute top-20 right-0 w-96 h-96 bg-blue-100/40 rounded-full blur-3xl -z-10" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-indigo-100/40 rounded-full blur-3xl -z-10" />

        <div className="max-w-4xl mx-auto text-center">
          {/* Eyebrow */}
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-6">
            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />
            Serving Gujarat's tribal communities
          </div>

          {/* Headline */}
          <h1 className="text-5xl md:text-6xl lg:text-7xl font-black text-slate-900 leading-[1.08] tracking-tight mb-6">
            Healthcare access{' '}
            <span className="relative">
              <span className="gradient-text">should not depend</span>
              <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 300 12" fill="none">
                <path d="M3 9C60 3 120 1 150 1C180 1 240 3 297 9" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" opacity="0.4"/>
              </svg>
            </span>
            <br />on distance.
          </h1>

          {/* Subtext */}
          <p className="text-xl text-slate-500 max-w-2xl mx-auto leading-relaxed mb-4">
            JeevaSetu AI brings hospital-grade symptom triage, doctor consultations, and health
            monitoring to every village in Gujarat — in Gujarati, and in your dialect.
          </p>
          <p className="text-lg text-slate-400 font-gujarati mb-10">
            જ્યાં ઇન્ટરનેટ નથી, ત્યાં પણ JeevaSetu છે.
          </p>

          {/* CTA buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/patient/register"
              className="btn-primary text-base px-8 py-4 rounded-2xl shadow-lg hover:shadow-xl hover:shadow-blue-200/50 w-full sm:w-auto">
              Start Health Check
              <span className="text-blue-200">→</span>
            </Link>
            <Link to="/login"
              className="btn-secondary text-base px-8 py-4 rounded-2xl w-full sm:w-auto">
              ASHA / PHC Login
            </Link>
          </div>

          {/* Emergency strip */}
          <div className="mt-8 inline-flex items-center gap-2 bg-red-50 border border-red-200 rounded-full px-4 py-2 text-sm text-red-700">
            <span className="animate-pulse-ring w-2.5 h-2.5 bg-red-500 rounded-full inline-block" />
            Emergency? <Link to="/patient/emergency" className="font-bold underline">Tap here</Link> or call 108
          </div>
        </div>

        {/* Mock phone UI */}
        <div className="mt-16 max-w-xs mx-auto">
          <div className="bg-slate-900 rounded-[2.5rem] p-2 shadow-2xl shadow-slate-900/40">
            <div className="bg-white rounded-[2rem] overflow-hidden">
              <div className="bg-blue-600 p-4 text-white">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-6 h-6 bg-white/20 rounded-full" />
                  <span className="font-semibold text-sm">JeevaSetu AI</span>
                  <span className="ml-auto text-xs bg-white/20 px-2 py-0.5 rounded-full">gu</span>
                </div>
                <p className="text-xs text-blue-100 mb-1">Triage Result</p>
                <p className="text-2xl font-bold">Moderate Risk</p>
                <p className="text-xs text-blue-200 mt-1">IBM Granite AI · 82% confidence</p>
              </div>
              <div className="p-4 space-y-3">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Next Steps</div>
                {['Visit PHC within 24 hours', 'Stay hydrated with ORS', 'Monitor temperature'].map((r, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className="w-4 h-4 bg-blue-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">{i+1}</span>
                    <span className="text-xs text-slate-700">{r}</span>
                  </div>
                ))}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                  <p className="text-[10px] text-amber-700">⚠️ Preliminary triage only — not a diagnosis</p>
                </div>
                <button className="w-full bg-blue-600 text-white text-xs font-semibold py-2.5 rounded-xl">
                  Connect to Doctor →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats ── */}
      <section className="py-16 bg-slate-900">
        <div className="max-w-4xl mx-auto px-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {STATS.map(s => (
              <div key={s.label} className="text-center">
                <p className="text-4xl font-black text-white">{s.value}</p>
                <p className="text-sm text-slate-400 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section className="py-20 px-5 bg-white">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-4xl font-black text-slate-900 tracking-tight mb-3">
              Built for Bharat's last mile
            </h2>
            <p className="text-lg text-slate-500">
              Every feature designed for rural connectivity, low literacy, and tribal dialects.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {FEATURES.map(f => (
              <div key={f.title} className="card-hover p-6">
                <div className="text-3xl mb-4">{f.icon}</div>
                <h3 className="font-bold text-slate-900 mb-2">{f.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Section ── */}
      <section className="py-20 px-5 bg-gradient-to-br from-blue-600 to-indigo-700">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-4xl font-black text-white mb-4 tracking-tight">
            Your health matters, wherever you are.
          </h2>
          <p className="text-blue-200 text-lg mb-8">
            Free for all patients. No smartphone required for basic triage.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/patient/register"
              className="bg-white text-blue-700 font-bold px-8 py-4 rounded-2xl hover:bg-blue-50 transition-colors shadow-lg tap">
              Register as Patient
            </Link>
            <Link to="/login"
              className="bg-white/10 border border-white/30 text-white font-bold px-8 py-4 rounded-2xl hover:bg-white/20 transition-colors tap">
              ASHA Worker Login
            </Link>
          </div>
          <p className="text-blue-300/60 text-sm mt-6">
            ⚠️ Hackathon prototype — for demonstration purposes only
          </p>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-slate-900 text-slate-400 py-10 px-5 text-center text-sm">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-5 h-5 bg-blue-600 rounded flex items-center justify-center">
            <span className="text-white font-bold text-xs">J</span>
          </div>
          <span className="font-semibold text-white">JeevaSetu AI</span>
        </div>
        <p>Bridging the gap between villages and healthcare · Gujarat, India</p>
        <p className="mt-1 text-slate-600">Built for the Gujarat Rural Healthcare Hackathon</p>
      </footer>
    </div>
  )
}
