/**
 * Speech-to-Text provider abstraction layer.
 *
 * Providers (in priority order):
 *   1. BrowserSTT   — Web Speech API (no network, no cost, best latency)
 *   2. ServerSTT    — Backend proxy (IBM Watson / Google / Azure via STT_PROVIDER env var)
 *
 * The factory `createSTTProvider()` returns the best available provider
 * for the current environment. All providers implement `STTProvider`.
 */

export type STTLocale = 'gu-IN' | 'hi-IN' | 'en-IN' | 'en-US'

export interface STTResult {
  transcript: string
  confidence: number        // 0–1, or -1 if unknown
  language_detected: string // BCP-47 tag
  provider: 'browser' | 'server' | 'mock'
  is_final: boolean
}

export interface STTProvider {
  readonly name: 'browser' | 'server' | 'mock'
  /** True if this provider is usable in the current environment */
  isAvailable(): boolean
  /** Start a recording session. Returns a cleanup function. */
  start(options: STTStartOptions): STTSession
}

export interface STTStartOptions {
  locale: STTLocale
  onInterim?: (text: string) => void    // partial result
  onFinal: (result: STTResult) => void  // committed result
  onError: (err: STTError) => void
  onStart?: () => void
  onEnd?: () => void
}

export interface STTSession {
  stop(): void
  abort(): void
}

export interface STTError {
  code: 'not_allowed' | 'not_supported' | 'no_speech' | 'network' | 'aborted' | 'unknown'
  message: string
}

// ── 1. Browser STT (Web Speech API) ──────────────────────────────────────────

class BrowserSTTProvider implements STTProvider {
  readonly name = 'browser' as const

  isAvailable(): boolean {
    return typeof window !== 'undefined' &&
      !!(
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition
      )
  }

  start(opts: STTStartOptions): STTSession {
    const SpeechRecognition =
      (window as any).SpeechRecognition ??
      (window as any).webkitSpeechRecognition

    const rec = new SpeechRecognition() as any
    rec.lang = opts.locale
    rec.interimResults = true    // stream partial results
    rec.maxAlternatives = 1
    rec.continuous = false

    rec.onstart = () => opts.onStart?.()

    rec.onresult = (e: any) => {
      const results = Array.from(e.results as SpeechRecognitionResultList)
      let interim = ''
      let final = ''
      let confidence = -1

      for (const result of results as SpeechRecognitionResult[]) {
        const alt = result[0]
        if (result.isFinal) {
          final += alt.transcript
          confidence = alt.confidence ?? -1
        } else {
          interim += alt.transcript
        }
      }

      if (interim) opts.onInterim?.(interim)
      if (final) {
        opts.onFinal({
          transcript: final.trim(),
          confidence,
          language_detected: opts.locale,
          provider: 'browser',
          is_final: true,
        })
      }
    }

    rec.onerror = (e: any) => {
      const codeMap: Record<string, STTError['code']> = {
        'not-allowed': 'not_allowed',
        'no-speech': 'no_speech',
        'network': 'network',
        'aborted': 'aborted',
        'service-not-allowed': 'not_allowed',
      }
      opts.onError({
        code: codeMap[e.error] ?? 'unknown',
        message: e.error ?? 'Unknown speech recognition error',
      })
    }

    rec.onend = () => opts.onEnd?.()

    try {
      rec.start()
    } catch (err) {
      opts.onError({ code: 'unknown', message: String(err) })
    }

    return {
      stop: () => { try { rec.stop() } catch (_) {} },
      abort: () => { try { rec.abort() } catch (_) {} },
    }
  }
}

// ── 2. Server STT (backend proxy — IBM Watson / Google / Azure) ───────────────

class ServerSTTProvider implements STTProvider {
  readonly name = 'server' as const

  isAvailable(): boolean {
    // Server STT is available when MediaRecorder and getUserMedia exist
    return typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      !!(navigator.mediaDevices?.getUserMedia)
  }

  start(opts: STTStartOptions): STTSession {
    let mediaRecorder: MediaRecorder | null = null
    let stream: MediaStream | null = null
    let aborted = false
    const chunks: Blob[] = []

    const cleanup = () => {
      stream?.getTracks().forEach(t => t.stop())
      stream = null
      mediaRecorder = null
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then(s => {
        if (aborted) { s.getTracks().forEach(t => t.stop()); return }
        stream = s
        mediaRecorder = new MediaRecorder(s)
        opts.onStart?.()

        mediaRecorder.ondataavailable = e => {
          if (e.data.size > 0) chunks.push(e.data)
        }

        mediaRecorder.onstop = async () => {
          if (aborted) { cleanup(); return }
          const blob = new Blob(chunks, { type: 'audio/webm' })
          try {
            const form = new FormData()
            form.append('audio', blob, 'recording.webm')
            form.append('locale', opts.locale)

            const token = localStorage.getItem('jeevasetu-auth')
              ? JSON.parse(localStorage.getItem('jeevasetu-auth')!).state?.token ?? ''
              : ''

            const res = await fetch('/api/v1/voice/transcribe', {
              method: 'POST',
              headers: token ? { Authorization: `Bearer ${token}` } : {},
              body: form,
            })

            if (!res.ok) throw new Error(`Server STT error: ${res.status}`)
            const data = await res.json()
            opts.onFinal({
              transcript: data.transcript,
              confidence: data.confidence ?? -1,
              language_detected: data.language_detected ?? opts.locale,
              provider: 'server',
              is_final: true,
            })
          } catch (err) {
            opts.onError({ code: 'network', message: String(err) })
          } finally {
            cleanup()
            opts.onEnd?.()
          }
        }

        mediaRecorder.start(250) // collect in 250ms chunks
      })
      .catch(err => {
        const code = err.name === 'NotAllowedError' ? 'not_allowed' : 'unknown'
        opts.onError({ code, message: err.message })
      })

    return {
      stop: () => { if (mediaRecorder?.state === 'recording') mediaRecorder.stop() },
      abort: () => {
        aborted = true
        if (mediaRecorder?.state === 'recording') mediaRecorder.stop()
        cleanup()
        opts.onEnd?.()
      },
    }
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

/**
 * Returns the best available STT provider for the current environment.
 * BrowserSTT is preferred (instant, offline-capable).
 * ServerSTT is the fallback when Web Speech API is unavailable.
 */
export function createSTTProvider(): STTProvider {
  const browser = new BrowserSTTProvider()
  if (browser.isAvailable()) return browser

  const server = new ServerSTTProvider()
  if (server.isAvailable()) return server

  // Last resort — typed keyboard input only (no provider)
  return {
    name: 'mock',
    isAvailable: () => false,
    start: (opts) => {
      opts.onError({ code: 'not_supported', message: 'Speech recognition not available on this device.' })
      return { stop: () => {}, abort: () => {} }
    },
  }
}

export const STT_LOCALE_MAP: Record<string, STTLocale> = {
  gu: 'gu-IN',
  hi: 'hi-IN',
  en: 'en-IN',
}
