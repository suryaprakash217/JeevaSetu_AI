import { INVENTORY, PHCS } from '@/lib/mockData'
import { ProgressBar } from '@/components/ui'
import { Package, AlertTriangle } from 'lucide-react'
import type { StockStatus } from '@/lib/mockData'

const STATUS_COLORS: Record<StockStatus, string> = {
  adequate: '#10b981', low: '#f59e0b', critical: '#f97316', out_of_stock: '#ef4444',
}

export default function MedicineStockMap() {
  const critical = INVENTORY.filter(i => i.status === 'out_of_stock' || i.status === 'critical')
  const phcAlerts = PHCS.map(phc => ({
    ...phc,
    criticalItems: INVENTORY.filter(i => i.phcId === phc.id && ['critical', 'out_of_stock'].includes(i.status)),
  })).filter(p => p.criticalItems.length > 0)

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <div className="border-b border-slate-800 px-6 py-4">
        <h1 className="text-xl font-bold">Medicine Stock Map</h1>
        <p className="text-slate-400 text-sm">{critical.length} critical items across {phcAlerts.length} PHCs</p>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        {/* Critical alert strip */}
        <div className="bg-red-900/30 border border-red-500/50 rounded-2xl p-4">
          <p className="font-bold text-red-400 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Critical / Out-of-Stock Items
          </p>
          <div className="grid sm:grid-cols-2 gap-2">
            {critical.map(item => {
              const phc = PHCS.find(p => p.id === item.phcId)
              return (
                <div key={item.id} className="flex items-center gap-3 bg-slate-800 rounded-xl px-3 py-2.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: STATUS_COLORS[item.status] }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{item.medicineName}</p>
                    <p className="text-xs text-slate-400">{phc?.name}</p>
                  </div>
                  <span className="text-xs font-bold shrink-0" style={{ color: STATUS_COLORS[item.status] }}>
                    {item.status === 'out_of_stock' ? 'OOS' : `${item.qty}/${item.threshold}`}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* PHC stock breakdown */}
        <div className="space-y-4">
          {phcAlerts.map(phc => (
            <div key={phc.id} className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700 flex items-center gap-3">
                <Package className="w-4 h-4 text-slate-500" />
                <span className="font-semibold text-white">{phc.name}</span>
                <span className="text-xs text-slate-400">{phc.district}</span>
                <span className="ml-auto text-xs text-red-400 font-semibold">{phc.criticalItems.length} critical</span>
              </div>
              <div className="p-4 space-y-3">
                {phc.criticalItems.map(item => (
                  <div key={item.id}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="text-slate-300">{item.medicineName}</span>
                      <span className="font-semibold" style={{ color: STATUS_COLORS[item.status] }}>
                        {item.qty}/{item.threshold} {item.unit}
                      </span>
                    </div>
                    <ProgressBar
                      value={item.qty} max={item.threshold}
                      color={item.status === 'out_of_stock' ? 'bg-slate-600' : 'bg-red-500'}
                      className="bg-slate-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* All inventory summary */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-700">
            <h3 className="font-semibold text-white">Full Inventory Summary</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  {['Medicine', 'PHC', 'Qty', 'Status', 'Category'].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-slate-400 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {INVENTORY.map(item => {
                  const phc = PHCS.find(p => p.id === item.phcId)
                  return (
                    <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                      <td className="px-5 py-3 text-slate-200 font-medium">{item.medicineName}</td>
                      <td className="px-5 py-3 text-slate-400 text-xs">{phc?.name}</td>
                      <td className="px-5 py-3 font-mono text-slate-300">{item.qty} {item.unit}</td>
                      <td className="px-5 py-3">
                        <span className="font-semibold text-xs" style={{ color: STATUS_COLORS[item.status] }}>
                          ● {item.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-400 text-xs">{item.category}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
