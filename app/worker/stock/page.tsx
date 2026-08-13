"use client";

/**
 * Medicine Stock Management
 *
 * Full-featured stock management for ASHA/PHC workers with:
 *   • Gujarat PHC availability map
 *   • Critical alerts panel
 *   • Run-out prediction table
 *   • Expiry date warnings
 *   • Stock transaction log
 *   • AI Stock Agent chat
 *   • PHC comparison table
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/utils/helpers";
import { formatDate, formatDateTime } from "@/lib/utils/helpers";
import { GujaratPHCMap } from "@/components/stock/GujaratPHCMap";
import type { StockAnalytics, AnalysedItem, PHCStockSummary, TransferSuggestion } from "@/lib/stock/engine";
import {
  Package, AlertTriangle, Clock, ArrowRightLeft,
  Bot, Send, Loader2, RefreshCw, ChevronDown, ChevronUp,
  TrendingDown, Calendar, Database, CheckCircle2,
  MapPin, Info, BarChart2, Plus, Minus,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  dataSource?: string;
  toolCalled?: string;
  supportingData?: unknown[];
  timestamp: string;
  loading?: boolean;
}

// ── Status config ─────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  ADEQUATE:      { label: "Adequate",      bg: "bg-green-100",  text: "text-green-700",  dot: "bg-green-500" },
  LOW:           { label: "Low",           bg: "bg-yellow-100", text: "text-yellow-700", dot: "bg-yellow-500" },
  CRITICAL:      { label: "Critical",      bg: "bg-orange-100", text: "text-orange-700", dot: "bg-orange-500" },
  OUT_OF_STOCK:  { label: "Out of Stock",  bg: "bg-red-100",    text: "text-red-700",    dot: "bg-red-500" },
} as const;

const EXPIRY_CONFIG = {
  expired:      { bg: "bg-red-100",    text: "text-red-700",    label: "Expired" },
  expiring_7d:  { bg: "bg-orange-100", text: "text-orange-700", label: "Exp. <7d" },
  expiring_30d: { bg: "bg-yellow-100", text: "text-yellow-700", label: "Exp. <30d" },
  ok:           { bg: "bg-gray-100",   text: "text-gray-500",   label: "OK" },
} as const;

// ── Skeleton ──────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-gray-100 rounded-lg", className)} />;
}

// ── Score badge ───────────────────────────────────────────────────────────────

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 80 ? "bg-green-100 text-green-700" :
    score >= 50 ? "bg-yellow-100 text-yellow-700" :
    score >= 20 ? "bg-orange-100 text-orange-700" :
    "bg-red-100 text-red-700";
  return (
    <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full tabular-nums", color)}>
      {score}/100
    </span>
  );
}

// ── Days remaining bar ────────────────────────────────────────────────────────

function DaysBar({ days }: { days: number | null }) {
  if (days === null) return <span className="text-gray-400 text-xs">—</span>;
  const pct = Math.min(100, (days / 30) * 100);
  const color = days <= 0 ? "bg-red-500" : days <= 3 ? "bg-red-400" : days <= 7 ? "bg-orange-400" : "bg-green-400";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn("text-xs tabular-nums font-medium w-8 text-right",
        days <= 0 ? "text-red-600" : days <= 7 ? "text-orange-600" : "text-gray-600")}>
        {days <= 0 ? "0d" : `${days}d`}
      </span>
    </div>
  );
}

// ── Stock Agent Chat Bubble ───────────────────────────────────────────────────

function AgentBubble({ msg }: { msg: AgentMessage }) {
  const [showData, setShowData] = useState(false);
  const isUser = msg.role === "user";

  if (msg.loading) {
    return (
      <div className="flex gap-2.5 items-start">
        <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
          <Bot className="w-4 h-4 text-amber-600" />
        </div>
        <div className="bg-white border border-gray-200 rounded-xl rounded-tl-none px-4 py-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
            <span className="text-sm text-gray-400">Querying database…</span>
          </div>
        </div>
      </div>
    );
  }

  if (isUser) {
    return (
      <div className="flex gap-2.5 items-start flex-row-reverse">
        <div className="w-7 h-7 rounded-full bg-amber-600 flex items-center justify-center flex-shrink-0">
          <span className="text-white text-xs font-bold">Y</span>
        </div>
        <div className="bg-amber-600 text-white rounded-xl rounded-tr-none px-4 py-3 max-w-[80%]">
          <p className="text-sm">{msg.content}</p>
        </div>
      </div>
    );
  }

  const lines = msg.content.split("\n");

  return (
    <div className="flex gap-2.5 items-start">
      <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Bot className="w-4 h-4 text-amber-600" />
      </div>
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="bg-white border border-gray-200 rounded-xl rounded-tl-none px-4 py-3 shadow-sm">
          <div className="space-y-1 text-sm text-gray-700">
            {lines.map((line, i) => {
              if (!line.trim()) return <div key={i} className="h-1" />;
              const parts = line.split(/(\*\*[^*]+\*\*)/g);
              const rendered = parts.map((p, j) =>
                p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : <span key={j}>{p}</span>
              );
              return <p key={i}>{rendered}</p>;
            })}
          </div>
        </div>
        {/* Source + data */}
        <div className="flex items-center gap-2 flex-wrap">
          {msg.toolCalled && (
            <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-700 border border-amber-100 px-2 py-0.5 rounded-full">
              <Database className="w-2.5 h-2.5" />
              {msg.toolCalled}
            </span>
          )}
          {msg.dataSource && (
            <button
              onClick={() => setShowData((p) => !p)}
              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600"
            >
              <Info className="w-3 h-3" />
              {showData ? "Hide source" : "Show source"}
            </button>
          )}
        </div>
        {showData && msg.dataSource && (
          <div className="bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-xs text-gray-500">
            <strong>Data source:</strong> {msg.dataSource}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Quick queries ─────────────────────────────────────────────────────────────

const QUICK_QUERIES = [
  "Which PHCs may run out of ORS within 7 days?",
  "Which medicines are critically low?",
  "Which medicines are expiring soon?",
  "Where should stock be transferred?",
];

// ── Transaction form ──────────────────────────────────────────────────────────

function TransactionForm({
  item,
  onClose,
  onSuccess,
}: {
  item: AnalysedItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [type, setType] = useState<"RECEIPT" | "CONSUMPTION" | "ADJUSTMENT" | "EXPIRY_WRITE_OFF">("RECEIPT");
  const [quantity, setQuantity] = useState(0);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (quantity === 0) return;
    setLoading(true);
    setError("");
    const delta =
      type === "RECEIPT" ? quantity :
      type === "CONSUMPTION" || type === "EXPIRY_WRITE_OFF" ? -Math.abs(quantity) :
      quantity; // ADJUSTMENT can be +/-
    try {
      const res = await fetch("/api/v1/stock/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phcId: item.phcId,
          medicineName: item.medicineName,
          type,
          quantity: delta,
          notes: notes || undefined,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error ?? "Transaction failed");
      } else {
        onSuccess();
        onClose();
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <h3 className="font-bold text-gray-900 text-lg">Record Transaction</h3>
        <p className="text-sm text-gray-500">
          <strong>{item.medicineName}</strong> at {item.phcName} — current: {item.quantity} {item.unit}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(["RECEIPT", "CONSUMPTION", "ADJUSTMENT", "EXPIRY_WRITE_OFF"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={cn(
                "py-2 text-xs font-semibold rounded-lg border transition-colors",
                type === t ? "bg-amber-600 text-white border-amber-600" : "border-gray-200 text-gray-600 hover:border-amber-300"
              )}
            >
              {t === "EXPIRY_WRITE_OFF" ? "Write-off (Expiry)" : t.replace("_", " ")}
            </button>
          ))}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Quantity ({type === "RECEIPT" ? "units received" : type === "CONSUMPTION" ? "units consumed" : type === "EXPIRY_WRITE_OFF" ? "units discarded" : "adjustment"})
          </label>
          <input
            type="number"
            min={1}
            value={quantity || ""}
            onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            placeholder="Enter quantity"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
            placeholder="Batch number, supplier, etc."
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 text-sm border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">Cancel</button>
          <button
            onClick={submit}
            disabled={loading || quantity === 0}
            className="flex-1 py-2.5 text-sm bg-amber-600 text-white rounded-xl hover:bg-amber-700 disabled:opacity-50 transition-colors font-medium"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Save Transaction"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function StockManagementPage() {
  const [analytics, setAnalytics] = useState<StockAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "map" | "critical" | "expiry" | "transfers" | "phcs">("overview");
  const [selectedPHC, setSelectedPHC] = useState<PHCStockSummary | null>(null);
  const [txItem, setTxItem] = useState<AnalysedItem | null>(null);

  // Agent chat
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "I'm the Medicine Stock Agent. Ask me about stock levels, expiry dates, or transfer opportunities.\n\nAll answers are computed from real inventory data — nothing is invented.",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [query, setQuery] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/stock/analytics");
      if (res.ok) setAnalytics(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function askAgent(text: string) {
    if (!text.trim() || chatLoading) return;
    const userMsg: AgentMessage = { id: crypto.randomUUID(), role: "user", content: text, timestamp: new Date().toISOString() };
    const loadingMsg: AgentMessage = { id: "loading", role: "assistant", content: "", loading: true, timestamp: new Date().toISOString() };
    setMessages((p) => [...p, userMsg, loadingMsg]);
    setQuery("");
    setChatLoading(true);
    try {
      const res = await fetch("/api/v1/stock/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text }),
      });
      const data = res.ok ? await res.json() : null;
      const assistantMsg: AgentMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data?.result?.answer ?? "Unable to process query — please try again.",
        dataSource: data?.result?.dataSource,
        toolCalled: data?.result?.toolCalled,
        supportingData: data?.result?.supportingData,
        timestamp: data?.computedAt ?? new Date().toISOString(),
      };
      setMessages((p) => p.filter((m) => m.id !== "loading").concat(assistantMsg));
    } catch {
      setMessages((p) =>
        p.filter((m) => m.id !== "loading").concat({ id: crypto.randomUUID(), role: "assistant", content: "Network error.", timestamp: new Date().toISOString() })
      );
    } finally {
      setChatLoading(false);
      inputRef.current?.focus();
    }
  }

  const tabs = [
    { id: "overview",  label: "Overview",    icon: BarChart2 },
    { id: "map",       label: "PHC Map",      icon: MapPin },
    { id: "critical",  label: "Critical",     icon: AlertTriangle },
    { id: "expiry",    label: "Expiry",       icon: Calendar },
    { id: "transfers", label: "Transfers",    icon: ArrowRightLeft },
    { id: "phcs",      label: "PHC Compare",  icon: BarChart2 },
  ] as const;

  const totalAlerts =
    (analytics?.criticalItems.length ?? 0) +
    (analytics?.expiringItems.length ?? 0) +
    (analytics?.runOutWithin7Days.length ?? 0);

  return (
    <div className="space-y-5">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Package className="w-6 h-6 text-amber-600" />
            Medicine Stock Management
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Real-time inventory across Gujarat PHCs</p>
        </div>
        <div className="flex items-center gap-3">
          {totalAlerts > 0 && (
            <span className="bg-red-100 text-red-700 text-sm font-semibold px-3 py-1 rounded-full border border-red-200">
              {totalAlerts} alerts
            </span>
          )}
          <button onClick={load} disabled={loading} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50">
            <RefreshCw className={cn("w-4 h-4 text-gray-500", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* ── Summary stat pills ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "PHCs Tracked", value: analytics?.phcSummaries.length ?? 0, icon: MapPin, color: "text-blue-600 bg-blue-50 border-blue-100" },
          { label: "Critical / OOS", value: analytics?.criticalItems.length ?? 0, icon: AlertTriangle, color: "text-red-600 bg-red-50 border-red-100" },
          { label: "Run-out <7d", value: analytics?.runOutWithin7Days.length ?? 0, icon: TrendingDown, color: "text-orange-600 bg-orange-50 border-orange-100" },
          { label: "Expiring <30d", value: analytics?.expiringItems.length ?? 0, icon: Calendar, color: "text-purple-600 bg-purple-50 border-purple-100" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className={cn("flex items-center gap-3 px-4 py-3 rounded-xl border", color)}>
            <Icon className="w-4 h-4 flex-shrink-0" />
            <div>
              <p className="text-2xl font-bold leading-none tabular-nums">{loading ? "—" : value}</p>
              <p className="text-xs font-medium opacity-80">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Two-column layout: panels + agent ───────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">

        {/* ── Left (3/5): tabbed panels ────────────────────────────────────── */}
        <div className="xl:col-span-3 space-y-4">
          {/* Tab bar */}
          <div className="flex gap-1 overflow-x-auto pb-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors flex-shrink-0",
                  activeTab === id ? "bg-amber-600 text-white shadow-sm" : "bg-white border border-gray-200 text-gray-600 hover:border-amber-300"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {id === "critical" && (analytics?.criticalItems.length ?? 0) > 0 && (
                  <span className="bg-red-500 text-white text-xs w-4 h-4 rounded-full flex items-center justify-center">
                    {Math.min((analytics?.criticalItems.length ?? 0), 9)}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {loading && !analytics ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : (
              <>
                {/* ── Overview ────────────────────────────────────────────── */}
                {activeTab === "overview" && analytics && (
                  <div>
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">All Medicines — All PHCs</h3>
                      <p className="text-xs text-gray-400">Computed at {formatDateTime(analytics.computedAt)}</p>
                    </div>
                    <div className="overflow-auto max-h-[500px]">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 sticky top-0 z-10">
                          <tr>
                            <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Medicine</th>
                            <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">PHC</th>
                            <th className="text-right px-4 py-3 font-semibold text-gray-600 text-xs">Qty</th>
                            <th className="px-4 py-3 font-semibold text-gray-600 text-xs">Status</th>
                            <th className="px-4 py-3 font-semibold text-gray-600 text-xs w-32">Days Left</th>
                            <th className="px-4 py-3 text-xs"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {analytics.allItems.map((item) => {
                            const sc = STATUS_CONFIG[item.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.ADEQUATE;
                            return (
                              <tr key={item.inventoryId} className="hover:bg-gray-50/50">
                                <td className="px-4 py-3">
                                  <p className="font-medium text-gray-800 text-xs">{item.medicineName}</p>
                                  {item.medicineNameGu && <p className="text-gray-400 text-xs">{item.medicineNameGu}</p>}
                                </td>
                                <td className="px-4 py-3 text-xs text-gray-500">{item.phcName}</td>
                                <td className="px-4 py-3 text-right font-mono text-gray-700 text-xs">
                                  {item.quantity} <span className="text-gray-400">{item.unit}</span>
                                </td>
                                <td className="px-4 py-3">
                                  <span className={cn("flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full", sc.bg, sc.text)}>
                                    <span className={cn("w-1.5 h-1.5 rounded-full", sc.dot)} />
                                    {sc.label}
                                  </span>
                                </td>
                                <td className="px-4 py-3 w-32">
                                  <DaysBar days={item.daysRemaining} />
                                </td>
                                <td className="px-4 py-2">
                                  <button
                                    onClick={() => setTxItem(item)}
                                    className="p-1.5 rounded-lg hover:bg-amber-50 text-gray-400 hover:text-amber-600 transition-colors"
                                    title="Record transaction"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ── Map ──────────────────────────────────────────────────── */}
                {activeTab === "map" && analytics && (
                  <div className="p-4">
                    <GujaratPHCMap
                      phcSummaries={analytics.phcSummaries}
                      onSelectPHC={(phc) => {
                        setSelectedPHC(phc);
                        setActiveTab("phcs");
                      }}
                    />
                    <p className="text-xs text-gray-400 text-center mt-2">
                      Click a PHC node to view details. Score = stock health (0–100).
                    </p>
                  </div>
                )}

                {/* ── Critical ────────────────────────────────────────────── */}
                {activeTab === "critical" && analytics && (
                  <div>
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">Critical & Out-of-Stock Items</h3>
                      <p className="text-xs text-gray-400">{analytics.criticalItems.length} items need immediate action</p>
                    </div>
                    {analytics.criticalItems.length === 0 ? (
                      <div className="flex items-center gap-2 px-5 py-6 text-sm text-green-600">
                        <CheckCircle2 className="w-4 h-4" /> All medicines adequately stocked
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-50">
                        {analytics.criticalItems.map((item) => {
                          const sc = STATUS_CONFIG[item.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.CRITICAL;
                          return (
                            <li key={item.inventoryId} className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50">
                              <span className={cn("w-2.5 h-2.5 rounded-full flex-shrink-0", sc.dot)} />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800">{item.medicineName}</p>
                                <p className="text-xs text-gray-400">{item.phcName} · {item.phcDistrict}</p>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className="text-sm font-mono text-gray-700">{item.quantity} {item.unit}</p>
                                <span className={cn("text-xs font-semibold", sc.text)}>{sc.label}</span>
                              </div>
                              <button onClick={() => setTxItem(item)} className="p-1.5 rounded-lg hover:bg-amber-50 text-gray-400 hover:text-amber-600">
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {/* ── Expiry ──────────────────────────────────────────────── */}
                {activeTab === "expiry" && analytics && (
                  <div>
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">Expiry Date Alerts</h3>
                      <p className="text-xs text-gray-400">{analytics.expiringItems.length} items expiring or already expired</p>
                    </div>
                    {analytics.expiringItems.length === 0 ? (
                      <div className="flex items-center gap-2 px-5 py-6 text-sm text-green-600">
                        <CheckCircle2 className="w-4 h-4" /> No expiry issues within 30 days
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-50">
                        {[...analytics.expiringItems]
                          .sort((a, b) => (a.daysUntilExpiry ?? 999) - (b.daysUntilExpiry ?? 999))
                          .map((item) => {
                            const ec = item.expiryStatus ? EXPIRY_CONFIG[item.expiryStatus] : EXPIRY_CONFIG.ok;
                            return (
                              <li key={item.inventoryId} className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50">
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-800">{item.medicineName}</p>
                                  <p className="text-xs text-gray-400">{item.phcName} · {item.quantity} {item.unit}</p>
                                </div>
                                <div className="text-right flex-shrink-0 space-y-0.5">
                                  <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", ec.bg, ec.text)}>
                                    {ec.label}
                                  </span>
                                  <p className="text-xs text-gray-400">
                                    {item.expiryDate ? formatDate(item.expiryDate) : "—"}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                      </ul>
                    )}
                  </div>
                )}

                {/* ── Transfers ───────────────────────────────────────────── */}
                {activeTab === "transfers" && analytics && (
                  <div>
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">Recommended Stock Transfers</h3>
                      <p className="text-xs text-gray-400">Surplus PHCs → Deficit PHCs</p>
                    </div>
                    {analytics.transferSuggestions.length === 0 ? (
                      <div className="flex items-center gap-2 px-5 py-6 text-sm text-green-600">
                        <CheckCircle2 className="w-4 h-4" /> No transfer opportunities identified
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-50">
                        {analytics.transferSuggestions.map((s, i) => (
                          <li key={i} className="px-5 py-3.5 hover:bg-gray-50">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full",
                                s.urgencyDays <= 0 ? "bg-red-100 text-red-700" :
                                s.urgencyDays <= 3 ? "bg-orange-100 text-orange-700" :
                                "bg-yellow-100 text-yellow-700"
                              )}>
                                {s.urgencyDays <= 0 ? "Urgent" : `${s.urgencyDays}d`}
                              </span>
                              <span className="text-sm font-medium text-gray-800">{s.medicine}</span>
                              <span className="text-xs text-gray-400 ml-auto">{s.suggestedQuantity} units</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <span className="font-medium text-green-700">{s.fromPhcName}</span>
                              <ArrowRightLeft className="w-3 h-3" />
                              <span className="font-medium text-red-700">{s.toPhcName}</span>
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5">{s.reason}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* ── PHC Comparison ───────────────────────────────────────── */}
                {activeTab === "phcs" && analytics && (
                  <div>
                    <div className="px-5 py-4 border-b border-gray-100">
                      <h3 className="font-semibold text-gray-900">PHC Stock Comparison</h3>
                      <p className="text-xs text-gray-400">{analytics.phcSummaries.length} PHCs</p>
                    </div>
                    <div className="overflow-auto max-h-[500px]">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 sticky top-0">
                          <tr>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">PHC</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-gray-600">Score</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-green-600">OK</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-yellow-600">Low</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-orange-600">Critical</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-red-600">OOS</th>
                            <th className="text-center px-3 py-3 text-xs font-semibold text-purple-600">Expiring</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {[...analytics.phcSummaries]
                            .sort((a, b) => a.stockHealthScore - b.stockHealthScore)
                            .map((phc) => (
                              <tr
                                key={phc.phcId}
                                className={cn("hover:bg-gray-50 cursor-pointer transition-colors",
                                  selectedPHC?.phcId === phc.phcId && "bg-amber-50")}
                                onClick={() => setSelectedPHC(phc === selectedPHC ? null : phc)}
                              >
                                <td className="px-4 py-3">
                                  <p className="font-medium text-gray-800 text-xs">{phc.phcName}</p>
                                  <p className="text-gray-400 text-xs">{phc.district}</p>
                                </td>
                                <td className="px-3 py-3 text-center"><ScoreBadge score={phc.stockHealthScore} /></td>
                                <td className="px-3 py-3 text-center text-xs font-semibold text-green-600">{phc.adequateItems}</td>
                                <td className="px-3 py-3 text-center text-xs font-semibold text-yellow-600">{phc.lowItems}</td>
                                <td className="px-3 py-3 text-center text-xs font-semibold text-orange-600">{phc.criticalItems}</td>
                                <td className="px-3 py-3 text-center text-xs font-semibold text-red-600">{phc.outOfStockItems}</td>
                                <td className="px-3 py-3 text-center text-xs font-semibold text-purple-600">{phc.expiringItems}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    {/* PHC detail panel */}
                    {selectedPHC && (
                      <div className="border-t border-gray-100 p-4 bg-amber-50/50">
                        <h4 className="font-semibold text-gray-900 text-sm mb-2">{selectedPHC.phcName} — Item Breakdown</h4>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {selectedPHC.items.map((item) => {
                            const sc = STATUS_CONFIG[item.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.ADEQUATE;
                            return (
                              <div key={item.inventoryId} className="flex items-center gap-3 text-xs">
                                <span className={cn("w-2 h-2 rounded-full flex-shrink-0", sc.dot)} />
                                <span className="flex-1 text-gray-700">{item.medicineName}</span>
                                <span className="font-mono text-gray-600">{item.quantity} {item.unit}</span>
                                <DaysBar days={item.daysRemaining} />
                                <button onClick={() => setTxItem(item)} className="p-1 hover:bg-amber-100 rounded text-gray-400 hover:text-amber-600">
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* ── Right (2/5): AI Stock Agent ──────────────────────────────────── */}
        <div className="xl:col-span-2 flex flex-col bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden" style={{ minHeight: 520, maxHeight: "80vh" }}>
          <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-gray-100 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex-shrink-0">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-sm">Medicine Stock Agent</p>
              <p className="text-xs text-amber-100">DB-grounded answers only</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => <AgentBubble key={msg.id} msg={msg} />)}
            <div ref={chatEndRef} />
          </div>

          {/* Quick queries */}
          {messages.length <= 2 && (
            <div className="px-4 pb-3 flex-shrink-0">
              <p className="text-xs text-gray-400 mb-2">Try asking:</p>
              <div className="flex flex-col gap-1.5">
                {QUICK_QUERIES.map((q) => (
                  <button
                    key={q}
                    onClick={() => askAgent(q)}
                    className="text-left text-xs bg-amber-50 text-amber-700 border border-amber-100 px-3 py-2 rounded-xl hover:bg-amber-100 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); askAgent(query); }}
            className="flex items-center gap-2 px-3 py-3 border-t border-gray-100 bg-gray-50 flex-shrink-0"
          >
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about stock, expiry, or transfers…"
              disabled={chatLoading}
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={chatLoading || !query.trim()}
              className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center hover:bg-amber-700 disabled:opacity-40 transition-colors flex-shrink-0"
            >
              {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>

      {/* Transaction modal */}
      {txItem && (
        <TransactionForm
          item={txItem}
          onClose={() => setTxItem(null)}
          onSuccess={load}
        />
      )}
    </div>
  );
}
