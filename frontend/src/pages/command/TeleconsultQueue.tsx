import { useState } from 'react'
import { TELECONSULTS } from '@/lib/mockData'
import { Avatar } from '@/components/ui'
import { severityBadge } from '@/lib/ui'
import { Video, Clock, AlertCircle, CheckCircle2, Users, Activity } from 'lucide-react'

export default function TeleconsultQueue() {
  const [completed, setCompleted] = useState<string[]>([])
  const queue = TELECONSULTS.filter(t => !completed.includes(t.id))
  const done = TELECONSULTS.filter(t => completed.includes(t.id))

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Teleconsultation Queue</h1>
            <p className="text-slate-400 text-sm">{queue.length} active · {done.length} completed today</p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-1.5 text-green-400">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              4 doctors online
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-6 space-y-4">
        {/* Queue */}
        <div className="space-y-3">
          {queue.map((tc, idx) => (
            <div key={tc.id}
              className={`bg-slate-800 rounded-2xl border overflow-hidden ${tc.severity === 'red' ? 'border-red-500/60' : 'border-slate-700'}`}>
              <div className={`h-0.5 ${tc.severity === 'red' ? 'bg-red-500' : tc.severity === 'yellow' ? 'bg-amber-500' : 'bg-green-500'}`} />
              <div className="p-5">
                <div className="flex items-start gap-4">
                  {/* Queue position */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg shrink-0 ${tc.status === 'in_progress' ? 'bg-green-600' : 'bg-slate-700'}`}>
                    {tc.status === 'in_progress' ? '▶' : idx + 1}
                  </div>

                  <Avatar name={tc.patientName} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="font-bold text-white">{tc.patientName}</p>
                      {severityBadge(tc.severity)}
                      {tc.severity === 'red' && <AlertCircle className="w-4 h-4 text-red-400 animate-pulse" />}
                    </div>
                    <p className="text-sm text-slate-400 mb-2">{tc.reason}</p>
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />
                        {tc.status === 'in_progress' ? 'In progress' : `Wait: ${tc.waitMins}m`}
                      </span>
                      <span>{tc.doctorName}</span>
                    </div>
                  </div>

                  <div className="flex gap-2 shrink-0">
                    {tc.status === 'in_progress' ? (
                      <button onClick={() => setCompleted(p => [...p, tc.id])}
                        className="flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-500 text-white text-sm font-semibold rounded-xl transition-colors tap">
                        <CheckCircle2 className="w-4 h-4" /> End Call
                      </button>
                    ) : (
                      <button className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-xl transition-colors tap">
                        <Video className="w-4 h-4" /> Join Call
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {queue.length === 0 && (
            <div className="bg-slate-800 rounded-2xl border border-slate-700 p-12 text-center">
              <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="font-bold text-white text-lg">Queue cleared!</p>
              <p className="text-slate-400 text-sm">All consultations completed for now.</p>
            </div>
          )}
        </div>

        {/* Completed */}
        {done.length > 0 && (
          <div>
            <p className="text-slate-400 text-sm font-medium mb-3">Completed Today</p>
            <div className="space-y-2">
              {done.map(tc => (
                <div key={tc.id} className="bg-slate-800/50 rounded-xl border border-slate-700/50 px-4 py-3 flex items-center gap-3 opacity-60">
                  <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                  <p className="text-sm text-slate-400">{tc.patientName}</p>
                  <span className="text-xs text-slate-500">· {tc.doctorName}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
