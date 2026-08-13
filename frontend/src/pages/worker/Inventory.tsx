import { useState, useEffect } from 'react'
import { api } from '@/lib/api'
import { Package, AlertTriangle, CheckCircle, TrendingDown, RefreshCw, Loader2 } from 'lucide-react'

type Status = 'adequate' | 'low' | 'critical' | 'out_of_stock'
const STATUS_CONFIG: Record<Status, { label: string; cls: string; icon: React.ElementType }> = {
  adequate:      { label: 'Adequate',     cls: 'text-green-700 bg-green-50',  icon: CheckCircle },
  low:           { label: 'Low',          cls: 'text-yellow-700 bg-yellow-50', icon: TrendingDown },
  critical:      { label: 'Critical',     cls: 'text-orange-700 bg-orange-50', icon: AlertTriangle },
  out_of_stock:  { label: 'Out of Stock', cls: 'text-red-700 bg-red-50',      icon: Package },
}

export default function WorkerInventory() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | Status>('all')

  const load = () => {
    setLoading(true)
    api.get('/inventory/').then(r => setItems(r.data)).finally(() => setLoading(false))
  }
  useEffect(load, [])

  const filtered = filter === 'all' ? items : items.filter(i => i.status === filter)
  const alertCount = items.filter(i => ['low', 'critical', 'out_of_stock'].includes(i.status)).length

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Medicine Inventory</h1>
          {alertCount > 0 && <p className="text-sm text-red-600 mt-0.5">⚠️ {alertCount} item(s) need attention</p>}
        </div>
        <button onClick={load} disabled={loading} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 tap-target">
          <RefreshCw className={`w-4 h-4 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['all', 'out_of_stock', 'critical', 'low', 'adequate'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-colors tap-target ${filter === f ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-blue-300'}`}>
            {f === 'all' ? 'All' : STATUS_CONFIG[f as Status].label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400"><Package className="w-10 h-10 mx-auto mb-2 opacity-40" /><p>No items</p></div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 font-semibold text-gray-600">Medicine</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Qty</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((item: any) => {
                const cfg = STATUS_CONFIG[item.status as Status] ?? STATUS_CONFIG.adequate
                const Icon = cfg.icon
                return (
                  <tr key={item.id} className="hover:bg-gray-50/50">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-gray-800">{item.medicine_name}</p>
                      {item.medicine_name_gu && <p className="text-xs text-gray-400">{item.medicine_name_gu}</p>}
                    </td>
                    <td className="text-right px-4 py-3.5 font-mono text-gray-700">{item.quantity} <span className="text-gray-400 text-xs">{item.unit}</span></td>
                    <td className="px-4 py-3.5">
                      <span className={`flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.cls}`}>
                        <Icon className="w-3.5 h-3.5" />{cfg.label}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
