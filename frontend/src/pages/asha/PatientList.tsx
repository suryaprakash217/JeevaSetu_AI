import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PATIENTS } from '@/lib/mockData'
import { PageShell, PageHeader, TabBar, Avatar, EmptyState } from '@/components/ui'
import { severityBadge, severityDot, fmtDate } from '@/lib/ui'
import { ChevronRight, Search, Users, Plus } from 'lucide-react'
import type { Severity } from '@/lib/mockData'

type Filter = 'all' | Severity

export default function PatientList() {
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')

  const filtered = PATIENTS
    .filter(p => filter === 'all' || p.severity === filter)
    .filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.village.toLowerCase().includes(search.toLowerCase()))

  return (
    <PageShell>
      <PageHeader
        title="My Patients"
        subtitle={`${PATIENTS.length} patients registered`}
        action={
          <Link to="/asha/register" className="btn-primary text-sm py-2 px-4">
            <Plus className="w-4 h-4" /> Register
          </Link>
        }
      />

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input className="input pl-10" placeholder="Search by name or village…"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {/* Filter tabs */}
      <TabBar
        tabs={[
          { value: 'all', label: 'All', count: PATIENTS.length },
          { value: 'red', label: 'High Risk', count: PATIENTS.filter(p => p.severity === 'red').length },
          { value: 'yellow', label: 'Moderate', count: PATIENTS.filter(p => p.severity === 'yellow').length },
          { value: 'green', label: 'Low Risk', count: PATIENTS.filter(p => p.severity === 'green').length },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {/* Patient list */}
      {filtered.length === 0 ? (
        <EmptyState icon={Users} title="No patients found" body="Try adjusting the search or filter." />
      ) : (
        <div className="space-y-2">
          {filtered.map(p => (
            <Link key={p.id} to={`/asha/patient/${p.id}`}
              className="card-hover flex items-center gap-4 p-4 block">
              <div className="relative shrink-0">
                <Avatar name={p.name} />
                <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${p.severity === 'red' ? 'bg-red-500 animate-pulse' : p.severity === 'yellow' ? 'bg-amber-400' : 'bg-green-500'}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900 text-sm">{p.name}</p>
                  {p.chronicConditions.length > 0 && (
                    <span className="badge-blue text-[10px]">{p.chronicConditions.length} chronic</span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{p.village} · {p.gender === 'F' ? 'F' : 'M'}, {p.age}y</p>
                <p className="text-xs text-slate-400">Last visit: {fmtDate(p.lastVisit)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {severityBadge(p.severity)}
                <ChevronRight className="w-4 h-4 text-slate-300" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageShell>
  )
}
