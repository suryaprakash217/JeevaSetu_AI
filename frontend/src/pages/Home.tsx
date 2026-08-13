import { Link } from 'react-router-dom'
import { Heart, Stethoscope, Users, BarChart3, Shield, Mic, Map } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700">
      <div className="max-w-4xl mx-auto px-4 pt-16 pb-20">
        {/* Hero */}
        <div className="text-center mb-14">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-full shadow-xl mb-6">
            <Heart className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-2">JeevaSetu AI</h1>
          <p className="text-xl text-blue-200 mb-1">Agentic Rural Healthcare Access Platform</p>
          <p className="text-blue-300">જીવાસેતુ AI — ગ્રામીણ અને આદિવાસી આરોગ્ય સુવિધા</p>
          <div className="mt-8">
            <Link to="/login" className="bg-white text-blue-700 font-bold px-10 py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all text-lg inline-block tap-target">
              Get Started →
            </Link>
          </div>
        </div>

        {/* Interfaces */}
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {[
            { icon: Stethoscope, title: 'Patient Portal', gu: 'દર્દી પોર્ટલ', desc: 'Voice-first symptom triage in Gujarati with colour-coded severity results.' },
            { icon: Users, title: 'ASHA / PHC Worker', gu: 'આશા / PHC કાર્યકર', desc: 'Patient registration, follow-up tracking, and offline inventory management.' },
            { icon: BarChart3, title: 'Command Center', gu: 'નિયંત્રણ કેન્દ્ર', desc: 'Real-time case feed, severity analytics, and stock alerts.' },
          ].map(({ icon: Icon, title, gu, desc }) => (
            <div key={title} className="bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-2xl p-6 border border-white/20 transition-all hover:border-white/40">
              <Icon className="w-8 h-8 text-white mb-4" />
              <h3 className="text-white font-bold text-lg">{title}</h3>
              <p className="text-blue-200 text-sm mb-2">{gu}</p>
              <p className="text-blue-100/80 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Feature chips */}
        <div className="flex flex-wrap justify-center gap-3 mb-8">
          {[
            { icon: Mic, label: 'Gujarati Voice Input' },
            { icon: Map, label: 'OpenStreetMap / Leaflet' },
            { icon: Shield, label: 'IBM Granite AI' },
          ].map(({ icon: Icon, label }) => (
            <span key={label} className="flex items-center gap-1.5 bg-white/10 text-white text-sm px-4 py-2 rounded-full border border-white/20">
              <Icon className="w-4 h-4" /> {label}
            </span>
          ))}
        </div>

        {/* Safety disclaimer */}
        <div className="bg-amber-900/40 border border-amber-600/50 rounded-xl px-5 py-4 flex items-start gap-3">
          <Shield className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-amber-200 text-sm leading-relaxed">
            <strong className="text-amber-100">Hackathon Prototype.</strong> JeevaSetu AI provides
            preliminary triage and risk indicators only. It does NOT diagnose diseases or replace
            qualified medical professionals.
          </p>
        </div>
      </div>
    </div>
  )
}
