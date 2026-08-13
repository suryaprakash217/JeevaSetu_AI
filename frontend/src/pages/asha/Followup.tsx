import { useState } from 'react'
import { FOLLOWUPS, PATIENTS } from '@/lib/mockData'
import { PageShell, PageHeader, Avatar, TabBar } from '@/components/ui'
import { fmtDate } from '@/lib/ui'
import { CheckCircle2, Phone, MessageSquare, Clock, AlertTriangle } from 'lucide-react'

type F = 'all' | 'pending' | 'completed'

export default function AshaFollowup() {
  const [filter, setFilter] = useState<F>('pending')
  const [completed, setCompleted] = useState<string[]>([])

  const shown = (filter === 'all' ? FOLLOWUPS : FOLLOWUPS.filter(f =>
    filter === 'completed' ? (f.status === 'completed' || completed.includes(f.id))
    : (f.status === 'pending' && !completed.includes(f.id))
  ))

  const markDone = (id: string) => setCompleted(p => [...p, id])

  return (
    <PageShell>
      <PageHeader title="Follow-up Management"
        subtitle={`${FOLLOWUPS.filter(f => f.status === 'pending' && !completed.includes(f.id)).length} pending today`} />

      <TabBar tabs={[
        { value: 'pending', label: 'Pending', count: FOLLOWUPS.filter(f => f.status === 'pending').length },
        { value: 'completed', label: 'Completed', count: FOLLOWUPS.filter(f => f.status === 'completed').length + completed.length },
        { value: 'all', label: 'All' },
      ]} value={filter} onChange={setFilter} />

      <div className="space-y-3">
        {shown.map(f => {
          const isDone = f.status === 'completed' || completed.includes(f.id)
          const isHigh = f.priority === 'high'
          return (
            <div key={f.id}
              className={`card p-4 transition-all ${isDone ? 'opacity-60' : ''} border-l-4 ${isHigh && !isDone ? 'border-l-red-500' : 'border-l-slate-200'}`}>
              <div className="flex items-start gap-3">
                <Avatar name={f.patientName} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <p className="font-semibold text-slate-900 text-sm">{f.patientName}</p>
                    {isHigh && !isDone && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                  </div>
                  <p className="text-sm text-blue-600 font-medium">{f.condition}</p>
                  <div className="flex items-center gap-4 mt-1">
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="w-3 h-3" /> Due {fmtDate(f.dueDate)}
                    </span>
                    <span className={`text-xs font-medium ${isHigh ? 'text-red-500' : f.priority === 'medium' ? 'text-amber-500' : 'text-slate-400'}`}>
                      {f.priority.toUpperCase()}
                    </span>
                  </div>
                </div>

                {isDone ? (
                  <CheckCircle2 className="w-6 h-6 text-green-500 shrink-0" />
                ) : (
                  <div className="flex gap-1.5">
                    <button className="p-2.5 bg-green-50 rounded-xl hover:bg-green-100 transition-colors tap">
                      <Phone className="w-4 h-4 text-green-600" />
                    </button>
                    <button className="p-2.5 bg-blue-50 rounded-xl hover:bg-blue-100 transition-colors tap">
                      <MessageSquare className="w-4 h-4 text-blue-600" />
                    </button>
                    <button onClick={() => markDone(f.id)}
                      className="p-2.5 bg-purple-50 rounded-xl hover:bg-purple-100 transition-colors tap">
                      <CheckCircle2 className="w-4 h-4 text-purple-600" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </PageShell>
  )
}
