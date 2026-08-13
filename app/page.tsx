import Link from "next/link";
import { Heart, Stethoscope, Users, BarChart3, Shield } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700">
      {/* Hero */}
      <div className="max-w-4xl mx-auto px-4 pt-16 pb-12 text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-full shadow-xl mb-6">
          <Heart className="w-10 h-10 text-red-500" />
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-white mb-3">JeevaSetu AI</h1>
        <p className="text-xl text-blue-200 mb-2">Agentic Rural Healthcare Access Platform</p>
        <p className="text-blue-300 text-lg">જીવાસેતુ AI — ગ્રામીણ અને આદિવાસી આરોગ્ય સુવિધા</p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-10">
          <Link
            href="/login"
            className="w-full sm:w-auto bg-white text-blue-700 font-bold px-8 py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all text-lg tap-target"
          >
            Get Started →
          </Link>
        </div>
      </div>

      {/* Interfaces */}
      <div className="max-w-4xl mx-auto px-4 pb-16">
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: Stethoscope,
              title: "Patient Portal",
              titleGu: "દર્દી પોર્ટલ",
              desc: "Voice-first symptom triage in Gujarati with colour-coded severity results.",
              href: "/patient",
              color: "from-blue-500 to-blue-700",
            },
            {
              icon: Users,
              title: "ASHA / PHC Worker",
              titleGu: "આશા / PHC કાર્યકર",
              desc: "Patient registration, follow-up tracking, and offline-capable inventory management.",
              href: "/worker",
              color: "from-green-500 to-green-700",
            },
            {
              icon: BarChart3,
              title: "Command Center",
              titleGu: "નિયંત્રણ કેન્દ્ર",
              desc: "Real-time case feed, severity analytics, teleconsultation queue, and stock alerts.",
              href: "/command",
              color: "from-purple-500 to-purple-700",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-2xl p-6 border border-white/20 transition-all hover:border-white/40"
            >
              <div className={`inline-flex p-3 rounded-xl bg-gradient-to-br ${item.color} shadow-lg mb-4`}>
                <item.icon className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-white font-bold text-lg">{item.title}</h3>
              <p className="text-blue-200 text-sm mb-2">{item.titleGu}</p>
              <p className="text-blue-100/80 text-sm leading-relaxed">{item.desc}</p>
            </Link>
          ))}
        </div>

        {/* Disclaimer */}
        <div className="mt-8 bg-amber-900/40 border border-amber-600/50 rounded-xl px-5 py-4 flex items-start gap-3">
          <Shield className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <p className="text-amber-200 text-sm leading-relaxed">
            <strong className="text-amber-100">Hackathon Prototype.</strong> JeevaSetu AI provides
            preliminary triage and risk indicators only. It does NOT diagnose diseases or replace
            qualified medical professionals. All triage results include a mandatory disclaimer.
          </p>
        </div>
      </div>
    </div>
  );
}
