/**
 * VoiceTriage — patient-facing symptom input screen.
 *
 * Flow:
 *   idle → request mic → listening → (partial transcript) → done → analysing → navigate to result
 *
 * STT provider: BrowserSTT (Web Speech API, gu-IN) → ServerSTT fallback → keyboard fallback
 * Language: Gujarati primary, Hindi, English supported
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Mic, MicOff, Loader2, ChevronRight, AlertCircle,
  Keyboard, KeyboardOff, Clock, Languages, CheckCircle2, X,
} from 'lucide-react'
import { Disclaimer } from '@/components/ui'
import { useAppStore } from '@/store/app'
import { useAuthStore } from '@/store/auth'
import { createSTTProvider, STT_LOCALE_MAP, type STTSession } from '@/lib/stt'
import { submitTriage } from '@/lib/triageApi'

// ── Phase state machine ────────────────────────────────────────────────────────
type Phase =
  | 'idle'           // waiting for user to tap mic
  | 'requesting'     // awaiting microphone permission
  | 'listening'      // recording in progress
  | 'done'           // transcript captured, ready to analyse
  | 'analysing'      // API call in flight
  | 'error'          // permission denied or STT unavailable

// ── Locale-aware labels ────────────────────────────────────────────────────────
const LABELS = {
  gu: {
    title: 'તમારા લક્ષણો કહો',
    sub: 'માઇક ટૅપ કરો અને ગુજરાતીમાં બોલો',
    hint: 'ઉ.દ.: "ત્રણ દિવસથી તાવ છે, માથું દુઃખે છે, ભૂખ નથી..."',
    typeLabel: 'ટાઇપ કરો',
    analyseBtn: 'AI સાથે તપાસ કરો',
    analysing: 'તપાસ ચાલી રહી છે…',
    tapToSpeak: 'ટૅપ કરો',
    tapToStop: 'બંધ કરો',
    reRecord: 'ફરી રેકૉર્ડ',
    recorded: 'નોંધ્યું',
  },
  hi: {
    title: 'अपने लक्षण बताएं',
    sub: 'माइक टैप करें और हिंदी में बोलें',
    hint: 'जैसे: "तीन दिन से बुखार है, सिर दर्द हो रहा है..."',
    typeLabel: 'टाइप करें',
    analyseBtn: 'AI से जाँचें',
    analysing: 'जाँच हो रही है…',
    tapToSpeak: 'टैप करें',
    tapToStop: 'रोकें',
    reRecord: 'फिर रिकॉर्ड करें',
    recorded: 'रिकॉर्ड हुआ',
  },
  en: {
    title: 'Describe your symptoms',
    sub: 'Tap the mic and speak clearly',
    hint: 'e.g. "I have had fever for 3 days, headache, no appetite..."',
    typeLabel: 'Type instead',
    analyseBtn: 'Check with AI',
    analysing: 'Analysing symptoms…',
    tapToSpeak: 'Tap to speak',
    tapToStop: 'Tap to stop',
    reRecord: 'Re-record',
    recorded: 'Recorded',
  },
}

// ── Quick symptom chips (bilingual) ──────────────────────────────────────────
const QUICK_CHIPS = [
  { en: 'Fever', gu: 'તાવ' },
  { en: 'Headache', gu: 'માથાનો દુઃખાવો' },
  { en: 'Cough', gu: 'ઉધરસ' },
  { en: 'Vomiting', gu: 'ઉલ્ટી' },
  { en: 'Diarrhoea', gu: 'ઝાડા' },
  { en: 'Body ache', gu: 'શરીર દુઃખે' },
  { en: 'Chest pain', gu: 'છાતી દુઃખે' },
  { en: 'Weakness', gu: 'નબળાઈ' },
  { en: 'Breathlessness', gu: 'શ્વાસ લેવામાં તકલીફ' },
  { en: 'Dizziness', gu: 'ચક્કર' },
]

// ── Language detection (basic heuristic) ─────────────────────────────────────
function detectLanguage(text: string): string {
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu'
  if (/[\u0900-\u097F]/.test(text)) return 'hi'
  return 'en'
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function VoiceTriage() {
  const navigate = useNavigate()
  const { locale } = useAppStore()
  const { token } = useAuthStore()
  const lbl = LABELS[locale as keyof typeof LABELS] ?? LABELS.en

  const [phase, setPhase] = useState<Phase>('idle')
  const [transcript, setTranscript] = useState('')
  const [interimText, setInterimText] = useState('')
  const [showKeyboard, setShowKeyboard] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [recordingSecs, setRecordingSecs] = useState(0)
  const [detectedLang, setDetectedLang] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const sttSessionRef = useRef<STTSession | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const sttProvider = useRef(createSTTProvider())

  // Recording timer
  useEffect(() => {
    if (phase === 'listening') {
      setRecordingSecs(0)
      timerRef.current = setInterval(() => setRecordingSecs(s => s + 1), 1000)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [phase])

  // Auto-stop after 90s
  useEffect(() => {
    if (recordingSecs >= 90) stopListening()
  }, [recordingSecs])

  const stopListening = useCallback(() => {
    sttSessionRef.current?.stop()
    sttSessionRef.current = null
  }, [])

  const startListening = useCallback(() => {
    setErrorMsg(null)
    setInterimText('')
    setPhase('requesting')

    const sttLocale = STT_LOCALE_MAP[locale] ?? 'gu-IN'

    if (!sttProvider.current.isAvailable()) {
      setPhase('error')
      setErrorMsg('Speech recognition is not supported on this browser. Please type your symptoms below.')
      setShowKeyboard(true)
      return
    }

    sttSessionRef.current = sttProvider.current.start({
      locale: sttLocale,
      onStart: () => setPhase('listening'),
      onInterim: (text) => setInterimText(text),
      onFinal: (result) => {
        setTranscript(result.transcript)
        setInterimText('')
        setDetectedLang(detectLanguage(result.transcript))
        setPhase('done')
        sttSessionRef.current = null
      },
      onError: (err) => {
        const msgs: Record<string, string> = {
          not_allowed: 'Microphone permission denied. Please allow microphone access or type below.',
          not_supported: 'Speech recognition not supported. Please type your symptoms.',
          no_speech: 'No speech detected. Please try again or type your symptoms.',
          network: 'Network error during speech recognition. Please type instead.',
          aborted: 'Recording stopped.',
          unknown: 'Could not capture speech. Please type your symptoms.',
        }
        setErrorMsg(msgs[err.code] ?? msgs.unknown)
        setPhase('error')
        setShowKeyboard(true)
        sttSessionRef.current = null
      },
      onEnd: () => {
        if (phase === 'listening') setPhase('idle')
        sttSessionRef.current = null
      },
    })
  }, [locale, phase])

  const toggleChip = (chip: typeof QUICK_CHIPS[number]) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(chip.en)) next.delete(chip.en)
      else next.add(chip.en)
      return next
    })
  }

  const handleAnalyse = async () => {
    const parts = [
      transcript.trim(),
      ...Array.from(selected),
    ].filter(Boolean)

    if (parts.length === 0) return

    const fullText = parts.join(', ')
    setPhase('analysing')

    try {
      const result = await submitTriage(fullText, locale, token)
      // Store result in sessionStorage so TriageResult can read it
      sessionStorage.setItem('triage_result', JSON.stringify(result))
      navigate('/patient/triage/result')
    } catch {
      setPhase('done')
      setErrorMsg('Could not analyse symptoms. Please check your connection and try again.')
    }
  }

  const clearTranscript = () => {
    setTranscript('')
    setInterimText('')
    setDetectedLang(null)
    setPhase('idle')
    setErrorMsg(null)
  }

  const hasInput = transcript.trim().length > 0 || selected.size > 0
  const fmtTimer = `${Math.floor(recordingSecs / 60).toString().padStart(2, '0')}:${(recordingSecs % 60).toString().padStart(2, '0')}`

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-blue-950 to-slate-900 text-white">
      <div className="max-w-lg mx-auto px-4 pt-10 pb-12 flex flex-col items-center min-h-screen">

        {/* ── Header ── */}
        <div className="text-center mb-8 animate-fade-in w-full">
          <p className="text-blue-400 text-xs font-semibold uppercase tracking-widest mb-2">
            AI Symptom Triage · IBM Granite
          </p>
          <h1 className="text-3xl font-bold mb-1">{lbl.title}</h1>
          <p className="text-slate-400 text-sm">{lbl.sub}</p>

          {/* Language badge */}
          <div className="mt-3 flex items-center justify-center gap-2">
            <Languages className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-500">
              {locale === 'gu' ? 'gu-IN · Gujarati & tribal dialects' : locale === 'hi' ? 'hi-IN · Hindi' : 'en-IN · English'}
            </span>
            {detectedLang && (
              <span className="text-xs bg-blue-800/60 text-blue-300 px-2 py-0.5 rounded-full">
                Detected: {detectedLang}
              </span>
            )}
          </div>
        </div>

        {/* ── Main mic button ── */}
        <div className="relative mb-6 flex flex-col items-center">
          {/* Animated rings when listening */}
          {phase === 'listening' && (
            <>
              <div className="absolute w-52 h-52 rounded-full border border-red-500/20 animate-ping" />
              <div className="absolute w-44 h-44 rounded-full border border-red-500/30 animate-[ping_1.5s_ease-in-out_infinite]" />
            </>
          )}

          <button
            onClick={
              phase === 'listening' ? stopListening :
              phase === 'idle' || phase === 'done' || phase === 'error' ? startListening :
              undefined
            }
            disabled={phase === 'analysing' || phase === 'requesting'}
            aria-label={
              phase === 'listening' ? 'Stop recording' :
              phase === 'analysing' ? 'Analysing…' :
              'Start recording'
            }
            className={[
              'relative w-36 h-36 rounded-full flex flex-col items-center justify-center gap-2',
              'font-semibold text-sm transition-all duration-300 shadow-2xl tap',
              'focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-offset-slate-900',
              phase === 'idle'       ? 'bg-blue-600 hover:bg-blue-500 hover:scale-105 shadow-blue-900/60 focus:ring-blue-500' : '',
              phase === 'requesting' ? 'bg-slate-600 cursor-wait animate-pulse' : '',
              phase === 'listening'  ? 'bg-red-600 hover:bg-red-500 shadow-red-900/60 focus:ring-red-500' : '',
              phase === 'analysing'  ? 'bg-slate-700 cursor-wait' : '',
              phase === 'done'       ? 'bg-green-600 hover:bg-green-500 shadow-green-900/60 focus:ring-green-500' : '',
              phase === 'error'      ? 'bg-slate-700 hover:bg-slate-600 focus:ring-slate-500' : '',
            ].join(' ')}
          >
            {phase === 'analysing' || phase === 'requesting' ? (
              <Loader2 className="w-12 h-12 animate-spin" />
            ) : phase === 'listening' ? (
              <MicOff className="w-12 h-12" />
            ) : phase === 'done' ? (
              <CheckCircle2 className="w-12 h-12" />
            ) : (
              <Mic className="w-12 h-12" />
            )}
            <span className="text-xs font-medium">
              {phase === 'idle'       ? lbl.tapToSpeak :
               phase === 'requesting' ? 'Starting…' :
               phase === 'listening'  ? lbl.tapToStop :
               phase === 'analysing'  ? 'Analysing…' :
               phase === 'done'       ? lbl.reRecord :
               'Try again'}
            </span>
          </button>

          {/* Recording timer */}
          {phase === 'listening' && (
            <div className="mt-3 flex items-center gap-1.5 text-red-400 text-sm font-mono animate-pulse">
              <Clock className="w-3.5 h-3.5" />
              {fmtTimer}
              <span className="text-xs text-slate-500">· max 90s</span>
            </div>
          )}
        </div>

        {/* ── Error banner ── */}
        {errorMsg && (
          <div className="w-full mb-4 flex items-start gap-3 bg-red-900/40 border border-red-700/50 rounded-xl px-4 py-3 text-sm text-red-300 animate-slide-up">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ── Transcript display ── */}
        {(transcript || interimText) && (
          <div className="w-full bg-white/10 backdrop-blur rounded-2xl p-4 mb-4 border border-white/20 animate-slide-up">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">
                {interimText ? 'Listening…' : 'Transcribed'}
              </p>
              {transcript && (
                <button onClick={clearTranscript} className="text-slate-500 hover:text-white tap-target p-1 rounded">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {interimText && (
              <p className="text-slate-400 italic text-sm leading-relaxed">{interimText}</p>
            )}
            {transcript && (
              <p className="text-white leading-relaxed">{transcript}</p>
            )}
          </div>
        )}

        {/* ── Keyboard toggle ── */}
        <button
          onClick={() => setShowKeyboard(!showKeyboard)}
          className="flex items-center gap-2 text-slate-400 hover:text-white text-sm transition-colors mb-3 tap-target px-3 py-1.5 rounded-lg hover:bg-white/5"
        >
          {showKeyboard ? <KeyboardOff className="w-4 h-4" /> : <Keyboard className="w-4 h-4" />}
          {showKeyboard ? 'Hide keyboard' : lbl.typeLabel}
        </button>

        {showKeyboard && (
          <div className="w-full mb-4 animate-slide-up">
            <textarea
              value={transcript}
              onChange={e => {
                setTranscript(e.target.value)
                setDetectedLang(detectLanguage(e.target.value))
                if (e.target.value) setPhase('done')
              }}
              placeholder={lbl.hint}
              rows={3}
              className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white text-sm
                         placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50
                         resize-none leading-relaxed font-gujarati"
            />
            <p className="text-xs text-slate-600 mt-1 text-right">{transcript.length} chars</p>
          </div>
        )}

        {/* ── Quick symptom chips ── */}
        <div className="w-full mb-6">
          <p className="text-xs text-slate-400 mb-2.5 font-semibold uppercase tracking-wide">Quick select</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_CHIPS.map(chip => {
              const active = selected.has(chip.en)
              return (
                <button
                  key={chip.en}
                  onClick={() => toggleChip(chip)}
                  className={[
                    'px-3 py-2 rounded-full text-sm border transition-all tap-target leading-none',
                    active
                      ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-900/40 scale-95'
                      : 'bg-white/10 border-white/20 text-slate-300 hover:border-blue-400 hover:text-white',
                  ].join(' ')}
                >
                  <span>{chip.en}</span>
                  <span className="ml-1 text-xs opacity-60 font-gujarati">· {chip.gu}</span>
                </button>
              )
            })}
          </div>
          {selected.size > 0 && (
            <p className="text-xs text-blue-400 mt-2">{selected.size} symptom{selected.size > 1 ? 's' : ''} selected</p>
          )}
        </div>

        {/* ── Analyse CTA ── */}
        <button
          onClick={handleAnalyse}
          disabled={!hasInput || phase === 'analysing' || phase === 'listening'}
          className={[
            'w-full py-4 font-bold text-lg rounded-2xl transition-all tap flex items-center justify-center gap-2',
            'focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-blue-400',
            hasInput && phase !== 'analysing'
              ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/40'
              : 'bg-slate-700 text-slate-500 cursor-not-allowed',
          ].join(' ')}
        >
          {phase === 'analysing' ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              {lbl.analysing}
            </>
          ) : (
            <>
              {lbl.analyseBtn}
              <ChevronRight className="w-5 h-5" />
            </>
          )}
        </button>

        {/* ── Footer info ── */}
        <div className="mt-5 text-center space-y-1">
          <p className="text-slate-500 text-xs">
            Powered by IBM Granite · Supports gu-IN, hi-IN, tribal dialects
          </p>
          <p className="text-slate-600 text-xs">
            Provider: {sttProvider.current.isAvailable() ? '🎤 Browser (Web Speech API)' : '📡 Server STT'}
          </p>
        </div>

        <div className="mt-4 w-full">
          <Disclaimer text="⚠️ This is a preliminary risk indicator only. This does NOT constitute a medical diagnosis. Always consult a qualified healthcare professional." />
        </div>
      </div>
    </div>
  )
}
