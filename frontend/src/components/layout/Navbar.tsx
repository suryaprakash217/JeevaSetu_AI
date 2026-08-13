import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'
import { useAppStore, type Locale } from '@/store/app'
import { Heart, LogOut, WifiOff } from 'lucide-react'

const LOCALES: { value: Locale; label: string }[] = [
  { value: 'gu', label: 'ગુજ' },
  { value: 'hi', label: 'हिं' },
  { value: 'en', label: 'EN' },
]

const ROLE_LINKS: Record<string, { href: string; label: string }[]> = {
  patient: [
    { href: '/patient/dashboard',  label: 'Dashboard' },
    { href: '/patient/triage',     label: 'Health Check' },
    { href: '/patient/teleconsult',label: 'Teleconsult' },
    { href: '/patient/followup',   label: 'Follow-ups' },
  ],
  asha_worker: [
    { href: '/asha',             label: 'Dashboard' },
    { href: '/asha/patients',    label: 'Patients' },
    { href: '/asha/high-risk',   label: 'High Risk' },
    { href: '/asha/followup',    label: 'Follow-ups' },
    { href: '/asha/inventory',   label: 'Inventory' },
    { href: '/asha/ai',          label: 'AI Assistant' },
  ],
  phc_staff: [
    { href: '/asha',             label: 'Workers' },
    { href: '/asha/patients',    label: 'Patients' },
    { href: '/patient/triage',   label: 'Triage' },
    { href: '/command',          label: 'Command' },
  ],
  administrator: [
    { href: '/asha',             label: 'Workers' },
    { href: '/asha/patients',    label: 'Patients' },
    { href: '/patient/triage',   label: 'Triage' },
    { href: '/command',          label: 'Command' },
  ],
}

export function Navbar() {
  const { user, logout } = useAuthStore()
  const { locale, setLocale, isOnline, offlineQueue } = useAppStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const links = user ? (ROLE_LINKS[user.role] ?? []) : []

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <nav className="sticky top-0 z-50 bg-blue-700 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2 font-bold text-lg shrink-0">
          <Heart className="w-5 h-5 text-red-300" />
          <span className="hidden sm:inline">JeevaSetu AI</span>
          <span className="sm:hidden">JSA</span>
        </Link>

        {/* Nav links */}
        <div className="flex items-center gap-0.5 overflow-x-auto no-scroll">
          {links.map((l) => {
            const active = pathname === l.href || pathname.startsWith(l.href + '/')
            return (
              <Link key={l.href} to={l.href}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap tap-target
                  ${active ? 'bg-blue-900 text-white' : 'hover:bg-blue-600 text-blue-100'}`}>
                {l.label}
              </Link>
            )
          })}
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="flex items-center gap-1 text-xs bg-orange-500 px-2 py-1 rounded-full">
              <WifiOff className="w-3 h-3" />
              {offlineQueue.length > 0 && offlineQueue.length}
            </span>
          )}

          {/* Language toggle */}
          <div className="flex items-center gap-0.5 bg-blue-800 rounded-lg px-1 py-0.5">
            {LOCALES.map((l) => (
              <button key={l.value} onClick={() => setLocale(l.value)}
                className={`px-2 py-1 rounded text-xs font-medium transition-colors
                  ${locale === l.value ? 'bg-white text-blue-700' : 'text-blue-200 hover:text-white'}`}>
                {l.label}
              </button>
            ))}
          </div>

          {user && (
            <button onClick={handleLogout}
              className="flex items-center gap-1 text-sm hover:text-blue-200 transition-colors tap-target"
              title="Sign out">
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline text-xs">{user.name.split(' ')[0]}</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  )
}
