import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'
import { useAppStore } from '@/store/app'
import { api } from '@/lib/api'
import { VoiceInput } from '@/components/patient/VoiceInput'
import { TriageCard, type TriageCardResult } from '@/components/patient/TriageCard'
import { DisclaimerBanner } from '@/components/layout/DisclaimerBanner'
import { Stethoscope, Loader2 } from 'lucide-react'

const DISCLAIMER = {
  gu: '⚠️ આ માત્ર પ્રારંભિક જોખમ સૂચક છે. આ તબીબી નિદાન નથી.',
  hi: '⚠️ यह केवल प्रारंभिक जोखिम संकेतक है। यह चिकित्सा निदान नहीं है।',
  en: '⚠️ This is a preliminary risk indicator only. This is NOT a medical diagnosis.',
}
const LABELS = {
  gu: { title: 'જીવાસેતુ AI', sub: 'તમારા લક્ષણો બોલો અથવા ટાઈપ કરો', placeholder: 'તમને શું તકલીફ છે?', btn: 'લક્ષણ તપાસો', loading: 'વિશ્લેષણ…' },
  hi: { title: 'जीवासेतु AI', sub: 'अपने लक्षण बोलें या टाइप करें', placeholder: 'आपको क्या तकलीफ है?', btn: 'लक्षण जांचें', loading: 'विश्लेषण…' },
  en: { title: 'JeevaSetu AI', sub: 'Speak or type your symptoms', placeholder: 'What are you feeling?', btn: 'Check Symptoms', loading: 'Analysing…' },
}

export default function PatientHome() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { locale } = useAppStore()
  const lbl = LABELS[locale as keyof typeof LABELS] ?? LABELS.en

  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<TriageResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit() {
    if (!text.trim() || loading) return
    setLoading(true); setError(null); setResult(null)
    try {
      const { data } = await api.post<TriageCardResult>('/triage/', { symptoms_raw: text, locale })
      setResult(data)
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? 'Triage failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="text-center pt-2">
        <div className="flex items-center justify-center gap-2 mb-1">
          <Stethoscope className="w-7 h-7 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">{lbl.title}</h1>
        </div>
        <p className="text-gray-500 text-sm">{lbl.sub}</p>
        {user && <p className="text-blue-600 text-sm mt-1">👋 {user.name}</p>}
      </div>

      {result ? (
        <TriageCard
          result={result}
          onConnectDoctor={() => navigate(`/patient/consult?session=${result.session_id}`)}
          onNewCheck={() => { setResult(null); setText('') }}
        />
      ) : (
        <>
          {/* Voice */}
          <div className="flex flex-col items-center gap-3 py-4">
            <VoiceInput
              onTranscript={(t) => setText((prev) => prev ? `${prev} ${t}` : t)}
              onError={setError}
              disabled={loading}
            />
            <p className="text-xs text-gray-400">gu-IN · hi-IN · en-IN supported</p>
          </div>

          {/* Text input */}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={lbl.placeholder}
            rows={4}
            disabled={loading}
            className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-base resize-none focus:outline-none focus:border-blue-400 bg-white disabled:bg-gray-50"
          />

          {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          <button
            onClick={handleSubmit}
            disabled={!text.trim() || loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-4 rounded-xl text-lg transition-colors tap-target flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            {loading ? lbl.loading : lbl.btn}
          </button>

          <p className="text-center text-xs text-gray-400 leading-relaxed px-4">
            {DISCLAIMER[locale as keyof typeof DISCLAIMER]}
          </p>
        </>
      )}
    </div>
  )
}
