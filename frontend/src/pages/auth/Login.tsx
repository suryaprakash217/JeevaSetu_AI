import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'
import { Heart, Loader2, Eye, EyeOff, ShieldAlert } from 'lucide-react'

// ── Demo accounts — these bypass the API (no backend required) ────────────────
const DEMO_ACCOUNTS = [
  {
    email: 'ramilaben@demo.local',
    name: 'Ramilaben Parmar',
    role: 'patient' as const,
    label: 'Patient',
    labelGu: 'દર્દી',
    cls: 'bg-blue-50 border-blue-200 text-blue-700',
    redirect: '/patient/dashboard',
  },
  {
    email: 'meenaben@demo.local',
    name: 'Meenaben Rathod',
    role: 'asha_worker' as const,
    label: 'ASHA Worker',
    labelGu: 'આશા કાર્યકર',
    cls: 'bg-green-50 border-green-200 text-green-700',
    redirect: '/asha',
  },
  {
    email: 'drshah@demo.local',
    name: 'Dr. Rajesh Shah',
    role: 'phc_staff' as const,
    label: 'PHC Staff',
    labelGu: 'PHC સ્ટાફ',
    cls: 'bg-purple-50 border-purple-200 text-purple-700',
    redirect: '/command',
  },
  {
    email: 'admin@demo.local',
    name: 'Admin User',
    role: 'administrator' as const,
    label: 'Administrator',
    labelGu: 'સંચાલક',
    cls: 'bg-orange-50 border-orange-200 text-orange-700',
    redirect: '/command',
  },
]

export default function LoginPage() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('demo')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function loginWithDemo(account: typeof DEMO_ACCOUNTS[number]) {
    setLoading(true)
    // Simulate brief network delay for realism
    setTimeout(() => {
      setAuth(
        { id: account.email, email: account.email, name: account.name, role: account.role, language_pref: 'gu' },
        'demo-token-' + account.role,
        'demo-refresh-' + account.role,
      )
      navigate(account.redirect)
      setLoading(false)
    }, 400)
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // Check if this matches a demo account (works offline)
    const demo = DEMO_ACCOUNTS.find(a => a.email === email)
    if (demo && (password === 'demo' || password === 'Demo@123')) {
      loginWithDemo(demo)
      return
    }

    // Real API login
    setLoading(true)
    try {
      const { api } = await import('@/lib/api')
      const { data } = await api.post('/auth/login', { email, password })
      const roleMap: Record<string, string> = { administrator: '/command', phc_staff: '/command', asha_worker: '/asha' }
      setAuth(
        { id: data.user_id, email, name: data.name, role: data.role, language_pref: 'gu' },
        data.access_token,
        data.refresh_token,
      )
      navigate(roleMap[data.role] ?? '/patient/dashboard')
    } catch {
      setError('Invalid credentials. Use a demo account above or check the backend.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md">
      {/* Brand */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-white rounded-full shadow-lg mb-4">
          <Heart className="w-8 h-8 text-red-500" />
        </div>
        <h1 className="text-3xl font-bold text-white">JeevaSetu AI</h1>
        <p className="text-blue-200 mt-1 text-sm">Agentic Rural Healthcare Access Platform</p>
        <p className="text-blue-300 text-sm font-gujarati mt-0.5">જીવાસેતુ AI — ગ્રામીણ આરોગ્ય સુવિધા</p>
      </div>

      <div className="bg-white rounded-2xl shadow-xl p-8">
        <h2 className="text-xl font-semibold text-gray-800 mb-6 text-center">Sign In</h2>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400 text-sm"
              placeholder="your@email.com" autoComplete="username" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-blue-400 text-sm"
                placeholder="••••••••"
                autoComplete="current-password"
              />
              <button type="button" onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>
          {error && (
            <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 px-3 py-2.5 rounded-lg">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              {error}
            </div>
          )}
          <button type="submit" disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-3.5 rounded-xl transition-colors tap-target flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {/* Demo accounts — one-click login */}
        <div className="mt-6 pt-5 border-t border-gray-100">
          <p className="text-xs text-center text-gray-500 mb-3 font-semibold tracking-wide uppercase">Quick Demo Access</p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map(a => (
              <button key={a.email}
                onClick={() => loginWithDemo(a)}
                disabled={loading}
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-all hover:opacity-80 active:scale-95 tap-target disabled:opacity-50 text-left ${a.cls}`}>
                <div className="font-semibold">{a.label}</div>
                <div className="opacity-70 font-gujarati text-[10px]">{a.labelGu}</div>
              </button>
            ))}
          </div>
          <p className="text-xs text-center text-gray-400 mt-2">One-click · No backend required · Password: "demo"</p>
        </div>
      </div>
      <p className="text-center text-blue-300 text-xs mt-4 opacity-70">Hackathon Prototype · Not for clinical use</p>
    </div>
  )
}
