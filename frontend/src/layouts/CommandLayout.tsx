import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'
import { useAppStore, type Locale } from '@/store/app'
import {
  Heart, LogOut, Globe, Activity, MapPin, AlertTriangle,
  Stethoscope, Package, Video, TrendingUp, Bell, WifiOff, ChevronLeft,
} from 'lucide-react'

const LOCALES: { value: Locale; label: string }[] = [
  { value: 'gu', label: 'ગુજ' },
  { value: 'hi', label: 'हिं' },
  { value: 'en', label: 'EN' },
]

const NAV_ITEMS = [
  { to: '/command',            label: 'Overview',       icon: Activity },
  { to: '/command/map',        label: 'Gujarat Map',    icon: MapPin },
  { to: '/command/risk-map',   label: 'Risk Map',       icon: AlertTriangle },
  { to: '/command/phc',        label: 'PHC Status',     icon: Stethoscope },
  { to: '/command/stock',      label: 'Stock',          icon: Package },
  { to: '/command/teleconsult',label: 'Teleconsult',    icon: Video },
  { to: '/command/alerts',     label: 'Alerts',         icon: Bell },
  { to: '/command/analytics',  label: 'Analytics',      icon: TrendingUp },
]

export function CommandLayout() {
  const { user, logout } = useAuthStore()
  const { locale, setLocale, isOnline } = useAppStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col">
      {/* ── Top bar ── */}
      <nav className="sticky top-0 z-50 bg-slate-950 border-b border-slate-800 text-white">
        <div className="max-w-screen-2xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          {/* Brand + back */}
          <div className="flex items-center gap-3 shrink-0">
            <Link to="/" className="flex items-center gap-2 font-bold text-lg">
              <Heart className="w-5 h-5 text-red-400" />
              <span className="hidden sm:inline text-white">JeevaSetu</span>
              <span className="hidden sm:inline text-slate-400 font-light text-sm ml-1">Command Center</span>
            </Link>
          </div>

          {/* Horizontal nav (md+) */}
          <div className="hidden md:flex items-center gap-0.5 overflow-x-auto">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to
              return (
                <Link key={to} to={to}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap
                    ${active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}>
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </Link>
              )
            })}
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="flex items-center gap-1 text-xs bg-orange-600 px-2 py-1 rounded-full">
                <WifiOff className="w-3 h-3" /> Offline
              </span>
            )}

            {/* Language toggle */}
            <div className="flex items-center gap-0.5 bg-slate-800 rounded-lg px-1 py-0.5">
              {LOCALES.map((l) => (
                <button key={l.value} onClick={() => setLocale(l.value)}
                  className={`px-2 py-1 rounded text-xs font-medium transition-colors
                    ${locale === l.value ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                  {l.label}
                </button>
              ))}
            </div>

            {user && (
              <button onClick={handleLogout}
                className="flex items-center gap-1 text-sm text-slate-400 hover:text-white transition-colors tap-target"
                title="Sign out">
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline text-xs">{user.name.split(' ')[0]}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile horizontal scroll nav */}
        <div className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto no-scroll">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = pathname === to
            return (
              <Link key={to} to={to}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors
                  ${active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 bg-slate-800 hover:text-white'
                  }`}>
                <Icon className="w-3 h-3" />
                {label}
              </Link>
            )
          })}
        </div>
      </nav>

      {/* ── Page content ── */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-800 py-3 px-4 text-center">
        <p className="text-xs text-slate-600">
          JeevaSetu AI · Healthcare Command Center ·{' '}
          <span className="text-amber-600">Prototype — Not for clinical use</span>
        </p>
      </footer>
    </div>
  )
}
