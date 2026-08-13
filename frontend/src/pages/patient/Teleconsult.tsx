import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TELECONSULTS } from '@/lib/mockData'
import { PageShell, PageHeader, SectionCard, Avatar, Disclaimer } from '@/components/ui'
import { severityBadge, fmtTime, SEVERITY_CONFIG } from '@/lib/ui'
import { Video, Phone, Calendar, Clock, ChevronRight, Star, ArrowLeft } from 'lucide-react'

const DOCTORS = [
  { name: 'Dr. Mihir Shah',   spec: 'General Physician',  rating: 4.8, wait: '8 min',  available: true,  lang: ['gu', 'hi', 'en'] },
  { name: 'Dr. Priya Patel',  spec: 'Internal Medicine',  rating: 4.9, wait: '12 min', available: true,  lang: ['gu', 'en'] },
  { name: 'Dr. Amit Desai',   spec: 'Neurologist',        rating: 4.7, wait: '25 min', available: true,  lang: ['en', 'hi'] },
  { name: 'Dr. Rekha Joshi',  spec: 'Paediatrician',      rating: 4.6, wait: '35 min', available: false, lang: ['gu', 'hi'] },
]

type Mode = 'select' | 'video' | 'phone' | 'booked'

export default function Teleconsultation() {
  const [mode, setMode] = useState<Mode>('select')
  const [selectedDoc, setSelectedDoc] = useState(0)

  if (mode === 'video') {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col">
        <div className="bg-slate-800 px-4 py-3 flex items-center justify-between">
          <button onClick={() => setMode('select')} className="btn-ghost text-slate-300"><ArrowLeft className="w-4 h-4" /> End call</button>
          <span className="text-sm font-medium">Connecting to {DOCTORS[selectedDoc].name}…</span>
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
        </div>

        {/* Video area */}
        <div className="flex-1 relative">
          <div className="absolute inset-0 bg-gradient-to-b from-slate-700 to-slate-900 flex items-center justify-center">
            <div className="text-center">
              <div className="w-24 h-24 bg-blue-600/30 rounded-full flex items-center justify-center mx-auto mb-4 animate-breath">
                <Video className="w-10 h-10 text-blue-400" />
              </div>
              <p className="text-slate-300 text-sm">Connecting…</p>
              <div className="flex gap-1.5 justify-center mt-3">
                {[0, 1, 2].map(i => (
                  <div key={i} className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
          {/* Self preview */}
          <div className="absolute bottom-24 right-4 w-28 h-20 bg-slate-700 rounded-xl border-2 border-slate-600 flex items-center justify-center">
            <span className="text-slate-400 text-xs">Your camera</span>
          </div>
        </div>

        {/* Controls */}
        <div className="bg-slate-800 px-6 py-5 flex items-center justify-around">
          {[
            { icon: '🎙️', label: 'Mute' }, { icon: '📹', label: 'Camera' },
            { icon: '🔊', label: 'Speaker' },
          ].map(({ icon, label }) => (
            <button key={label} className="flex flex-col items-center gap-1.5 w-14 h-14 bg-slate-700 rounded-full justify-center tap hover:bg-slate-600 transition-colors">
              <span className="text-xl">{icon}</span>
            </button>
          ))}
          <button onClick={() => setMode('booked')} className="flex flex-col items-center gap-1.5 w-14 h-14 bg-red-600 rounded-full justify-center tap hover:bg-red-500 transition-colors">
            <Phone className="w-6 h-6 text-white rotate-[135deg]" />
          </button>
        </div>
      </div>
    )
  }

  if (mode === 'booked') {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-sm w-full animate-slide-up">
          <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Calendar className="w-10 h-10 text-blue-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Booked!</h2>
          <p className="text-slate-500 mb-1">{DOCTORS[selectedDoc].name}</p>
          <p className="text-sm text-slate-400 mb-6">Today · 2:00 PM · Video call</p>
          <Link to="/patient/appointment" className="btn-primary w-full">View Appointment</Link>
          <Link to="/patient/dashboard" className="btn-ghost w-full mt-2 justify-center">← Dashboard</Link>
        </div>
      </div>
    )
  }

  return (
    <PageShell className="max-w-lg">
      <PageHeader title="Teleconsultation" subtitle="Connect with a doctor now" />

      {/* Consultation type */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { icon: Video, label: 'Video Call', sub: 'See and talk to a doctor', color: 'border-blue-300 bg-blue-50', action: () => setMode('video') },
          { icon: Phone, label: 'Phone Call', sub: 'Doctor calls you back', color: 'border-green-300 bg-green-50', action: () => setMode('phone') },
        ].map(({ icon: Icon, label, sub, color, action }) => (
          <button key={label} onClick={action}
            className={`card p-5 border-2 text-left hover:shadow-md transition-all tap ${color}`}>
            <Icon className="w-7 h-7 text-slate-700 mb-3" />
            <p className="font-semibold text-slate-900">{label}</p>
            <p className="text-xs text-slate-500 mt-0.5">{sub}</p>
          </button>
        ))}
      </div>

      {/* Available doctors */}
      <SectionCard title="Available Doctors">
        <div className="space-y-3">
          {DOCTORS.map((doc, i) => (
            <button key={doc.name} onClick={() => setSelectedDoc(i)}
              className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all tap ${selectedDoc === i ? 'border-blue-500 bg-blue-50' : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}>
              <Avatar name={doc.name} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 text-sm">{doc.name}</p>
                <p className="text-xs text-slate-500">{doc.spec}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                  <span className="text-xs font-medium text-slate-600">{doc.rating}</span>
                  <span className="text-slate-300">·</span>
                  <div className={`w-1.5 h-1.5 rounded-full ${doc.available ? 'bg-green-500' : 'bg-slate-300'}`} />
                  <span className={`text-xs ${doc.available ? 'text-green-600' : 'text-slate-400'}`}>
                    {doc.available ? `Wait: ${doc.wait}` : 'Unavailable'}
                  </span>
                </div>
              </div>
              <div className="flex gap-1">
                {doc.lang.map(l => <span key={l} className="badge-gray">{l}</span>)}
              </div>
            </button>
          ))}
        </div>
      </SectionCard>

      <button onClick={() => setMode('video')}
        className="btn-primary w-full text-lg py-4">
        <Video className="w-5 h-5" />
        Start Consultation
      </button>

      <Disclaimer text="Teleconsultation is a supplement, not a replacement, for in-person medical care." />
    </PageShell>
  )
}
