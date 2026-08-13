"use client";

import { useState, useEffect } from "react";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils/helpers";
import { Package, AlertTriangle, TrendingDown, CheckCircle, RefreshCw, Loader2 } from "lucide-react";

interface InventoryItem {
  id: string;
  medicineName: string;
  medicineNameGu?: string;
  quantity: number;
  unit: string;
  reorderThreshold: number;
  status: "ADEQUATE" | "LOW" | "CRITICAL" | "OUT_OF_STOCK";
  phc: { name: string; district: string };
}

const STATUS_CONFIG = {
  ADEQUATE: { label: "Adequate", icon: CheckCircle, color: "text-green-600 bg-green-50" },
  LOW: { label: "Low", icon: TrendingDown, color: "text-yellow-600 bg-yellow-50" },
  CRITICAL: { label: "Critical", icon: AlertTriangle, color: "text-orange-600 bg-orange-50" },
  OUT_OF_STOCK: { label: "Out of Stock", icon: Package, color: "text-red-600 bg-red-50" },
};

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "LOW" | "CRITICAL" | "OUT_OF_STOCK">("ALL");
  const { isOnline } = useAppStore();

  async function loadInventory() {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/inventory");
      if (res.ok) setInventory((await res.json()).inventory ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadInventory(); }, []);

  const filtered = filter === "ALL"
    ? inventory
    : inventory.filter((i) => i.status === filter);

  const alertCount = inventory.filter((i) => ["LOW", "CRITICAL", "OUT_OF_STOCK"].includes(i.status)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Medicine Inventory</h1>
          {alertCount > 0 && (
            <p className="text-sm text-red-600 font-medium mt-0.5">⚠️ {alertCount} items need attention</p>
          )}
        </div>
        <button onClick={loadInventory} disabled={loading || !isOnline} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50">
          <RefreshCw className={cn("w-4 h-4 text-gray-500", loading && "animate-spin")} />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["ALL", "OUT_OF_STOCK", "CRITICAL", "LOW"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-colors tap-target",
              filter === f ? "bg-blue-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:border-blue-300"
            )}
          >
            {f === "ALL" ? "All" : STATUS_CONFIG[f].label}
            {f !== "ALL" && (
              <span className="ml-1.5 text-xs opacity-80">
                ({inventory.filter((i) => i.status === f).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
          <p>No inventory items found</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 font-semibold text-gray-600">Medicine</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Qty</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600 hidden md:table-cell">PHC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((item) => {
                const cfg = STATUS_CONFIG[item.status];
                const Icon = cfg.icon;
                return (
                  <tr key={item.id} className="hover:bg-gray-50/50">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-gray-800">{item.medicineName}</p>
                      {item.medicineNameGu && <p className="text-xs text-gray-400">{item.medicineNameGu}</p>}
                    </td>
                    <td className="text-right px-4 py-3.5 font-mono text-gray-700">
                      {item.quantity} <span className="text-gray-400 text-xs">{item.unit}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={cn("flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold", cfg.color)}>
                        <Icon className="w-3.5 h-3.5" />
                        {cfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-gray-500 hidden md:table-cell">
                      {item.phc?.name ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
