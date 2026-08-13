import { useState, useRef } from 'react'
import { PageShell, PageHeader, Disclaimer } from '@/components/ui'
import { Mic, MicOff, Send, Bot, User, Loader2, Sparkles } from 'lucide-react'

type Msg = { id: string; role: 'user' | 'assistant'; text: string; time: string }

const INITIAL_MESSAGES: Msg[] = [
  {
    id: 'm0', role: 'assistant',
    text: 'નમસ્તે! હું JeevaSetu AI assistant છું. હું ASHA workers ને clinical guidance, triage support, અને patient management માં મદદ કરું છું.\n\nHello! I am the JeevaSetu AI assistant. Ask me about symptoms, triage guidance, medicine dosages, or patient management.',
    time: 'Now',
  },
]

const QUICK_PROMPTS = [
  'High fever in child — red flags?',
  'TB DOTS missed dose — protocol?',
  'ORS preparation instructions',
  'Malaria RDT positive — next steps?',
]

const DEMO_RESPONSES: Record<string, string> = {
  'High fever in child — red flags?':
    '🚨 Red flags in paediatric fever (refer immediately):\n• Temperature > 40°C / 104°F\n• Seizures or altered consciousness\n• Stiff neck (meningitis risk)\n• Rash (petechiae — possible dengue/meningococcal)\n• Difficulty breathing\n• Child not responding normally\n• Signs of dehydration (sunken eyes, no tears)\n\n✅ Action: Call 108 and refer to PHC / District Hospital immediately.',
  'TB DOTS missed dose — protocol?':
    '📋 DOTS Missed Dose Protocol:\n\n• Missed 1–2 doses: Give dose immediately, continue schedule\n• Missed >2 doses in 1st phase: Extend treatment, restart from missed doses\n• Missed >2 doses in 2nd phase: Contact PHC Medical Officer immediately\n\n⚠️ Important:\n• Never restart treatment without MO approval\n• Sputum test may be required\n• Document in patient register\n\nContact your PHC MO: +91 76011 23456',
}

export default function AIAssistant() {
  const [messages, setMessages] = useState<Msg[]>(INITIAL_MESSAGES)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const send = async (text?: string) => {
    const msg = text ?? input.trim()
    if (!msg) return

    const userMsg: Msg = { id: Date.now().toString(), role: 'user', text: msg, time: 'Now' }
    setMessages(p => [...p, userMsg])
    setInput('')
    setLoading(true)

    await new Promise(r => setTimeout(r, 1200))

    const reply = DEMO_RESPONSES[msg] ?? `This is a demonstration response for: "${msg}"\n\nIn production, IBM Granite AI provides evidence-based clinical guidance for ASHA workers, including symptom triage, medication protocols, referral criteria, and follow-up guidance.\n\n⚠️ Always consult a qualified medical officer for clinical decisions.`

    setMessages(p => [...p, { id: (Date.now() + 1).toString(), role: 'assistant', text: reply, time: 'Now' }])
    setLoading(false)
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
  }

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-700 to-blue-600 text-white px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold">AI Clinical Assistant</h1>
            <p className="text-blue-200 text-xs flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Powered by IBM Granite
            </p>
          </div>
          <div className="ml-auto w-2 h-2 bg-green-400 rounded-full" />
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 max-w-2xl mx-auto w-full">
        {messages.map(m => (
          <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''} animate-slide-up`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.role === 'assistant' ? 'bg-blue-600' : 'bg-slate-700'}`}>
              {m.role === 'assistant' ? <Bot className="w-4 h-4 text-white" /> : <User className="w-4 h-4 text-white" />}
            </div>
            <div className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${m.role === 'assistant' ? 'bg-white border border-slate-200 text-slate-800 shadow-sm' : 'bg-blue-600 text-white'}`}>
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3 animate-fade-in">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-center gap-2">
              {[0, 1, 2].map(i => (
                <div key={i} className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts */}
      <div className="px-4 pb-2 max-w-2xl mx-auto w-full">
        <div className="flex gap-2 overflow-x-auto no-scroll pb-1">
          {QUICK_PROMPTS.map(p => (
            <button key={p} onClick={() => send(p)}
              className="shrink-0 px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-xs rounded-full hover:border-blue-400 hover:text-blue-600 transition-colors tap">
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="px-4 pb-2 max-w-2xl mx-auto w-full">
        <p className="text-[10px] text-center text-slate-400">⚠️ AI guidance only — always follow MO instructions for clinical decisions</p>
      </div>

      {/* Input */}
      <div className="bg-white border-t border-slate-200 px-4 py-3 max-w-2xl mx-auto w-full">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            placeholder="Ask about symptoms, protocols, medicines…"
            rows={1}
            className="flex-1 input resize-none max-h-32 py-2.5"
          />
          <button onClick={() => send()} disabled={!input.trim() || loading}
            className="btn-primary p-3 rounded-xl disabled:opacity-50">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  )
}
