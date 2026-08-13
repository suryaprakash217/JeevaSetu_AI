import { useState } from 'react'
import { INVENTORY, PHCS } from '@/lib/mockData'
import { PageShell, PageHeader, TabBar, ProgressBar } from '@/components/ui'
import { Package, AlertTriangle, CheckCircle, TrendingDown, RefreshCw } from 'lucide-react'
import type { StockStatus } from '@/lib/mockData'

const STATUS_CONFIG: Record<StockStatus, { label: string; cls: string; icon: React.ElementType; color: string }> = {
  adequate:     { label: 'Adequate',     cls: 'badge-green',   icon: CheckCircle,  color: 'bg-green-500' },
  low:          { label: 'Low',          cls: 'badge-yellow',  icon: TrendingDown, color: 'bg-amber-500' },
  critical:     { label: 'Critical',     cls: 'badge-red',     icon: AlertTriangle, color: 'bg-red-500' },
  out_of_stock: { label: 'Out of Stock', cls: 'badge-red',     icon: Package,      color: 'bg-slate-400' },
}

export default function MedicineInventory() {
  const [filter, setFilter] = useState<StockStatus | 'all'>('all')
  const [phcFilter, setPhcFilter] = useState('all')

  const alerts = INVENTORY.filter(i => ['critical', 'out_of_stock'].includes(i.status))
  const shown = INVENTORY
    .filter(i => filter === 'all' || i.status === filter)
    .filter(i => phcFilter === 'all' || i.phcId === phcFilter)

  return (
    <PageShell>
      <PageHeader title="Medicine Inventory"
        subtitle={`${alerts.length} items need attention`}
        action={
          <button className="btn-ghost text-slate-500">
            <RefreshCw className="w-4 h-4" />
          </button>
        }
      />

      {/* Alert strip */}
      {alerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <p className="font-semibold text-red-700 text-sm mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> {alerts.length} Critical Stock Alerts
          </p>
          <div className="space-y-1.5">
            {alerts.map(a => {
              const phc = PHCS.find(p => p.id === a.phcId)
              return (
                <div key={a.id} className="flex items-center gap-2 text-sm">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full shrink-0" />
                  <span className="text-red-700 font-medium">{a.medicineName}</span>
                  <span className="text-red-500 text-xs">— {phc?.name}</span>
                  <span className={`ml-auto text-[10px] ${a.status === 'out_of_stock' ? 'badge-red' : 'badge-yellow'}`}>
                    {a.status === 'out_of_stock' ? 'OUT' : `${a.qty} left`}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Filter tabs */}
      <TabBar tabs={[
        { value: 'all', label: 'All', count: INVENTORY.length },
        { value: 'out_of_stock', label: 'Out of Stock', count: INVENTORY.filter(i => i.status === 'out_of_stock').length },
        { value: 'critical', label: 'Critical', count: INVENTORY.filter(i => i.status === 'critical').length },
        { value: 'low', label: 'Low', count: INVENTORY.filter(i => i.status === 'low').length },
        { value: 'adequate', label: 'Adequate', count: INVENTORY.filter(i => i.status === 'adequate').length },
      ]} value={filter} onChange={f => setFilter(f as any)} />

      {/* Inventory list */}
      <div className="card overflow-hidden">
        <div className="divide-y divide-slate-50">
          {shown.map(item => {
            const st = STATUS_CONFIG[item.status]
            const StatusIcon = st.icon
            const pct = item.qty > 0 ? Math.min((item.qty / (item.threshold * 2)) * 100, 100) : 0
            return (
              <div key={item.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.status === 'adequate' ? 'bg-green-50' : item.status === 'out_of_stock' ? 'bg-red-50' : 'bg-amber-50'}`}>
                    <StatusIcon className={`w-4 h-4 ${item.status === 'adequate' ? 'text-green-600' : item.status === 'out_of_stock' ? 'text-red-500' : 'text-amber-600'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900 text-sm">{item.medicineName}</p>
                      <span className={`badge-gray text-[10px]`}>{item.category}</span>
                    </div>
                    {item.medicineNameGu && <p className="text-xs text-slate-400 font-gujarati">{item.medicineNameGu}</p>}
                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                        <span>{item.qty} {item.unit}</span>
                        <span>Reorder at {item.threshold}</span>
                      </div>
                      <ProgressBar
                        value={item.qty} max={item.threshold * 2}
                        color={item.status === 'adequate' ? 'bg-green-500' : item.status === 'low' ? 'bg-amber-500' : item.status === 'critical' ? 'bg-red-400' : 'bg-slate-300'}
                      />
                    </div>
                  </div>
                  <span className={st.cls}>{st.label}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </PageShell>
  )
}
