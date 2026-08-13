import { useSearchParams, Link } from 'react-router-dom'
import { PhoneCall, Video, Calendar, ArrowLeft } from 'lucide-react'
import { DisclaimerBanner } from '@/components/layout/DisclaimerBanner'

export default function PatientConsult() {
  const [params] = useSearchParams()
  const sessionId = params.get('session')

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/patient" className="p-2 rounded-lg hover:bg-gray-100 tap-target">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">Connect to a Doctor</h1>
      </div>

      <DisclaimerBanner text="⚠️ This is a preliminary triage platform. For emergencies, call 108 immediately." />

      <div className="grid gap-4">
        {[
          { Icon: Video, title: 'Video Consultation', desc: 'Connect via video call', color: 'border-blue-200 bg-blue-50', btn: 'bg-blue-600 hover:bg-blue-700', label: 'Start Video Call' },
          { Icon: PhoneCall, title: 'Phone Consultation', desc: 'Request a callback', color: 'border-green-200 bg-green-50', btn: 'bg-green-600 hover:bg-green-700', label: 'Request Callback' },
          { Icon: Calendar, title: 'Schedule PHC Visit', desc: 'Book a slot at your nearest PHC', color: 'border-purple-200 bg-purple-50', btn: 'bg-purple-600 hover:bg-purple-700', label: 'Book Appointment' },
        ].map(({ Icon, title, desc, color, btn, label }) => (
          <div key={title} className={`rounded-2xl border-2 p-5 space-y-3 ${color}`}>
            <div className="flex items-center gap-3">
              <Icon className="w-6 h-6 text-gray-700" />
              <div>
                <h3 className="font-semibold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            </div>
            <button className={`w-full ${btn} text-white font-semibold py-3 rounded-xl transition-colors tap-target`}>
              {label}
            </button>
          </div>
        ))}
      </div>

      {sessionId && <p className="text-xs text-center text-gray-400">Session: {sessionId}</p>}
    </div>
  )
}
