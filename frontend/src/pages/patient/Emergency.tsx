import { Link } from 'react-router-dom'
import { Phone, AlertTriangle, MapPin, Heart, Truck, MessageSquare } from 'lucide-react'

const EMERGENCY_ACTIONS = [
  {
    id: 'ambulance',
    icon: Truck,
    title: 'Call Ambulance',
    subtitle: 'Free emergency — 108',
    href: 'tel:108',
    cls: 'bg-red-600 text-white',
    iconCls: 'text-white',
  },
  {
    id: 'hospital',
    icon: Heart,
    title: 'Nearest Hospital',
    subtitle: 'Government District Hospital',
    href: '#',
    cls: 'bg-white border-2 border-red-200 text-slate-900',
    iconCls: 'text-red-500',
  },
  {
    id: 'asha',
    icon: Phone,
    title: 'Call ASHA Worker',
    subtitle: 'Savitaben Tadvi · +91 76013 34455',
    href: 'tel:+917601334455',
    cls: 'bg-white border-2 border-blue-200 text-slate-900',
    iconCls: 'text-blue-500',
  },
  {
    id: 'phc',
    icon: MapPin,
    title: 'PHC Vagad',
    subtitle: '2.4 km away · Open 24h',
    href: '#',
    cls: 'bg-white border-2 border-green-200 text-slate-900',
    iconCls: 'text-green-500',
  },
]

const RED_FLAGS = [
  'Chest pain or pressure',
  'Difficulty breathing',
  'Unconscious or not responding',
  'Sudden weakness / face drooping / slurred speech',
  'Severe bleeding',
  'Snake / dog bite',
  'Child with high fever + seizures',
  'Heavy bleeding during pregnancy',
]

export default function EmergencyHelp() {
  return (
    <div className="min-h-screen bg-red-50">
      {/* Header */}
      <div className="bg-red-600 text-white px-4 pt-12 pb-8 text-center">
        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="w-9 h-9 text-red-600" />
        </div>
        <h1 className="text-3xl font-black mb-1">Emergency Help</h1>
        <p className="text-red-200">Act fast — every second matters</p>
        {/* Big 108 button */}
        <a href="tel:108"
          className="mt-6 inline-flex items-center gap-3 bg-white text-red-600 font-black text-3xl px-10 py-5 rounded-2xl shadow-lg hover:bg-red-50 transition-colors tap animate-pulse-ring">
          <Phone className="w-8 h-8" /> 108
        </a>
        <p className="text-red-200 text-sm mt-2">Free emergency ambulance · 24/7</p>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">

        {/* Action buttons */}
        <div className="space-y-3">
          {EMERGENCY_ACTIONS.map(a => {
            const Icon = a.icon
            const Component = a.href.startsWith('tel:') ? 'a' : 'button'
            return (
              <Component key={a.id} href={a.href as any}
                className={`w-full flex items-center gap-4 p-4 rounded-2xl shadow-sm hover:shadow-md transition-all tap ${a.cls}`}>
                <div className={`w-12 h-12 rounded-xl ${a.cls.includes('bg-red-600') ? 'bg-white/20' : 'bg-slate-50'} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-6 h-6 ${a.iconCls}`} />
                </div>
                <div className="text-left">
                  <p className="font-bold text-base">{a.title}</p>
                  <p className={`text-sm ${a.cls.includes('bg-red-600') ? 'text-red-200' : 'text-slate-500'}`}>{a.subtitle}</p>
                </div>
              </Component>
            )
          })}
        </div>

        {/* Red flag symptoms */}
        <div className="card p-5 border-2 border-red-100">
          <p className="font-bold text-red-700 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Seek immediate help if you have:
          </p>
          <ul className="space-y-2">
            {RED_FLAGS.map(r => (
              <li key={r} className="flex items-start gap-2 text-sm text-slate-700">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full mt-1.5 shrink-0" />
                {r}
              </li>
            ))}
          </ul>
        </div>

        {/* Nearby PHC map placeholder */}
        <div className="card p-4 flex items-center gap-3">
          <MapPin className="w-5 h-5 text-blue-600 shrink-0" />
          <div>
            <p className="font-semibold text-slate-900 text-sm">PHC Vagad — 2.4 km</p>
            <p className="text-xs text-slate-500">24h Emergency · Tapi District</p>
          </div>
          <Link to="/command" className="ml-auto text-xs text-blue-600 hover:underline">Map →</Link>
        </div>

        <Link to="/patient/dashboard" className="btn-ghost w-full justify-center text-slate-500">← Back to Dashboard</Link>
      </div>
    </div>
  )
}
