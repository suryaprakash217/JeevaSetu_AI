/**
 * Voice input component with Web Speech API (Gujarati/Hindi/English).
 * Designed so server-side STT providers can be swapped via STT_PROVIDER env var.
 */
import { useState, useRef, useCallback } from 'react'
import { Mic, MicOff, Loader2, CheckCircle } from 'lucide-react'
import { useAppStore } from '@/store/app'

type State = 'idle' | 'listening' | 'processing' | 'done' | 'error'

const LANG_MAP: Record<string, string> = { gu: 'gu-IN', hi: 'hi-IN', en: 'en-IN' }

interface VoiceInputProps {
  onTranscript: (text: string) => void
  onError?: (err: string) => void
  disabled?: boolean
}

export function VoiceInput({ onTranscript, onError, disabled }: VoiceInputProps) {
  const [state, setState] = useState<State>('idle')
  const recognitionRef = useRef<any>(null)
  const { locale } = useAppStore()

  const start = useCallback(() => {
    if (disabled || state !== 'idle') return

    const SpeechRecognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      onError?.('Speech recognition is not supported in this browser. Please type your symptoms.')
      setState('error')
      setTimeout(() => setState('idle'), 2500)
      return
    }

    const rec = new SpeechRecognition()
    rec.lang = LANG_MAP[locale] ?? 'gu-IN'
    rec.interimResults = false
    rec.maxAlternatives = 1
    recognitionRef.current = rec

    rec.onstart = () => setState('listening')
    rec.onresult = (e: any) => {
      const t = e.results[0]?.[0]?.transcript ?? ''
      setState('done')
      onTranscript(t)
      setTimeout(() => setState('idle'), 1500)
    }
    rec.onerror = (e: any) => {
      setState('error')
      onError?.(e.error === 'no-speech' ? 'No speech detected. Please try again.' : e.error)
      setTimeout(() => setState('idle'), 2000)
    }
    rec.onend = () => { if (state === 'listening') setState('idle') }
    rec.start()
  }, [disabled, state, locale, onTranscript, onError])

  const stop = useCallback(() => {
    recognitionRef.current?.stop()
  }, [])

  const CONFIGS: Record<State, { icon: React.ElementType; label: string; cls: string }> = {
    idle:       { icon: Mic,         label: 'Tap to speak',  cls: 'bg-blue-600 hover:bg-blue-700 text-white' },
    listening:  { icon: MicOff,      label: 'Tap to stop',   cls: 'bg-red-500 hover:bg-red-600 text-white animate-pulse' },
    processing: { icon: Loader2,     label: 'Processing…',   cls: 'bg-gray-400 text-white cursor-wait' },
    done:       { icon: CheckCircle, label: 'Got it!',       cls: 'bg-green-600 text-white' },
    error:      { icon: MicOff,      label: 'Try again',     cls: 'bg-orange-500 text-white' },
  }

  const cfg = CONFIGS[state]
  const Icon = cfg.icon

  return (
    <button
      onClick={state === 'listening' ? stop : start}
      disabled={disabled || state === 'processing'}
      className={`flex flex-col items-center justify-center gap-2 w-28 h-28 rounded-full shadow-lg transition-all duration-200 tap-target ${cfg.cls}`}
      aria-label={cfg.label}
      aria-pressed={state === 'listening'}
    >
      <Icon className={`w-10 h-10 ${state === 'processing' ? 'animate-spin' : ''}`} />
      <span className="text-xs font-medium">{cfg.label}</span>
    </button>
  )
}
