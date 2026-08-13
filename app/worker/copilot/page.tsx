"use client";

/**
 * ASHA Copilot — AI-powered daily workflow dashboard.
 *
 * Five live panels loaded from the database:
 *   1. High-Priority Patients (RED / YELLOW triage)
 *   2. Follow-ups Due Today
 *   3. Missed Follow-ups
 *   4. Medicine Stock Alerts
 *   5. Teleconsultation Requests
 *
 * AI Chat assistant — every answer is backed by structured DB data.
 * The assistant NEVER invents patient information.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import { cn } from "@/lib/utils/helpers";
import { formatDate, formatDateTime } from "@/lib/utils/helpers";
import {
  AlertTriangle, Clock, XCircle, Package, Video,
  Bot, Send, Loader2, RefreshCw, ChevronRight,
  Database, CheckCircle2, Calendar, Phone,
  Sparkles, Info, User,
} from "lucide-react";
import { DisclaimerBanner } from "@/components/layout/DisclaimerBanner";

// ── Types ─────────────────────────────────────────────────────────────────────

interface HighRiskPatient {
  id: string;
  name: string;
  village: string;
  chronicConditions: string[];
  lastSeverity: string;
  lastTriageAt: string;
  escalationRequired: boolean;
}

interface DueFollowup {
  id: string;
  patientId: string;
  patientName: string;
  village: string;
  dueDate: string;
  channel: string;
  condition: string | null;
  daysOverdue: number;
}

interface MissedFollowup extends DueFollowup {
  missedDays: number;
}

interface StockAlert {
  id: string;
  medicineName: string;
  quantity: number;
  unit: string;
  status: string;
  reorderThreshold: number;
  phcName: string;
  daysRemaining: number | null;
}

interface DashboardData {
  highRisk: { data: HighRiskPatient[]; count: number; source: string };
  dueFollowups: { data: DueFollowup[]; count: number; source: string };
  missedFollowups: { data: MissedFollowup[]; count: number; source: string };
  stock: { data: StockAlert[]; count: number; source: string };
  fetchedAt: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  groundedOn?: string[];
  timestamp: string;
  loading?: boolean;
}

// ── Severity badges ───────────────────────────────────────────────────────────

const SEVERITY_BADGE: Record<string, string> = {
  RED: "bg-red-100 text-red-700 border border-red-200",
  YELLOW: "bg-yellow-100 text-yellow-700 border border-yellow-200",
  GREEN: "bg-green-100 text-green-700 border border-green-200",
};

const STOCK_BADGE: Record<string, string> = {
  OUT_OF_STOCK: "bg-red-100 text-red-700",
  CRITICAL: "bg-orange-100 text-orange-700",
  LOW: "bg-yellow-100 text-yellow-700",
  ADEQUATE: "bg-green-100 text-green-700",
};

// ── Suggested queries ─────────────────────────────────────────────────────────

const SUGGESTED_QUERIES = [
  "Who needs follow-up today?",
  "Which patients are high risk?",
  "Which medicines are running low?",
  "Show patients who missed their appointment.",
  "Which patients should I visit first?",
];

// ── Panel skeleton ────────────────────────────────────────────────────────────

function PanelSkeleton() {
  return (
    <div className="animate-pulse space-y-3 p-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-14 bg-gray-100 rounded-xl" />
      ))}
    </div>
  );
}

// ── Source badge ──────────────────────────────────────────────────────────────

function SourceBadge({ source }: { source: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-gray-400 bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-full">
      <Database className="w-2.5 h-2.5" />
      {source}
    </span>
  );
}

// ── High-Risk Patients Panel ──────────────────────────────────────────────────

function HighRiskPanel({ data, count, source, loading }: {
  data: HighRiskPatient[];
  count: number;
  source: string;
  loading: boolean;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-red-50">
        <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
          <AlertTriangle className="w-4 h-4 text-red-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 text-sm">High Priority Patients</h3>
          <p className="text-xs text-gray-500">RED / YELLOW triage in last 7 days</p>
        </div>
        <span className={cn(
          "text-lg font-bold tabular-nums",
          count > 0 ? "text-red-600" : "text-gray-400"
        )}>{count}</span>
      </div>
      {loading ? <PanelSkeleton /> : count === 0 ? (
        <div className="flex items-center gap-2 px-5 py-4 text-sm text-green-600">
          <CheckCircle2 className="w-4 h-4" /> No high-risk patients
        </div>
      ) : (
        <ul className="divide-y divide-gray-50">
          {data.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
              <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 uppercase",
                SEVERITY_BADGE[p.lastSeverity] ?? "bg-gray-100 text-gray-600")}>
                {p.lastSeverity}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{p.name}</p>
                <p className="text-xs text-gray-400 truncate">
                  {p.village}
                  {p.chronicConditions.length > 0 && (
                    <span className="ml-1 text-purple-500">· {p.chronicConditions.join(", ")}</span>
                  )}
                </p>
              </div>
              <div className="text-right text-xs text-gray-400 flex-shrink-0">
                {formatDate(p.lastTriageAt)}
                {p.escalationRequired && (
                  <p className="text-red-500 font-medium">⚠ Escalate</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!loading && (
        <div className="px-5 py-2 border-t border-gray-50">
          <SourceBadge source={source} />
        </div>
      )}
    </div>
  );
}

// ── Follow-ups Panel ──────────────────────────────────────────────────────────

function FollowupsPanel({ data, count, source, loading, title, icon: Icon, color }: {
  data: DueFollowup[];
  count: number;
  source: string;
  loading: boolean;
  title: string;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className={cn("flex items-center gap-3 px-5 py-4 border-b border-gray-100", color)}>
        <div className="w-8 h-8 rounded-full bg-white/60 flex items-center justify-center flex-shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 text-sm">{title}</h3>
          <p className="text-xs text-gray-500">Pending reminders</p>
        </div>
        <span className={cn("text-lg font-bold tabular-nums", count > 0 ? "text-orange-600" : "text-gray-400")}>
          {count}
        </span>
      </div>
      {loading ? <PanelSkeleton /> : count === 0 ? (
        <div className="flex items-center gap-2 px-5 py-4 text-sm text-green-600">
          <CheckCircle2 className="w-4 h-4" /> All clear
        </div>
      ) : (
        <ul className="divide-y divide-gray-50">
          {data.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0",
                f.daysOverdue > 2 ? "bg-red-100 text-red-600" :
                  f.daysOverdue > 0 ? "bg-orange-100 text-orange-600" :
                    "bg-blue-100 text-blue-600"
              )}>
                {f.channel === "whatsapp" ? "W" : f.channel === "call" ? "C" : "S"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{f.patientName}</p>
                <p className="text-xs text-gray-400 truncate">
                  {f.village}
                  {f.condition && <span className="ml-1 text-purple-500">· {f.condition}</span>}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xs text-gray-400">{formatDate(f.dueDate)}</p>
                {f.daysOverdue > 0 && (
                  <p className="text-xs text-orange-500 font-medium">{f.daysOverdue}d overdue</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!loading && (
        <div className="px-5 py-2 border-t border-gray-50">
          <SourceBadge source={source} />
        </div>
      )}
    </div>
  );
}

// ── Stock Alerts Panel ────────────────────────────────────────────────────────

function StockPanel({ data, count, source, loading }: {
  data: StockAlert[];
  count: number;
  source: string;
  loading: boolean;
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-amber-50">
        <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
          <Package className="w-4 h-4 text-amber-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 text-sm">Medicine Stock Alerts</h3>
          <p className="text-xs text-gray-500">Low / critical / out of stock at your PHC</p>
        </div>
        <span className={cn("text-lg font-bold tabular-nums", count > 0 ? "text-amber-600" : "text-gray-400")}>
          {count}
        </span>
      </div>
      {loading ? <PanelSkeleton /> : count === 0 ? (
        <div className="flex items-center gap-2 px-5 py-4 text-sm text-green-600">
          <CheckCircle2 className="w-4 h-4" /> All medicines adequately stocked
        </div>
      ) : (
        <ul className="divide-y divide-gray-50">
          {data.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
              <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0",
                STOCK_BADGE[s.status] ?? "bg-gray-100 text-gray-600")}>
                {s.status === "OUT_OF_STOCK" ? "Out" :
                  s.status === "CRITICAL" ? "Critical" :
                    s.status === "LOW" ? "Low" : s.status}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{s.medicineName}</p>
                <p className="text-xs text-gray-400">{s.phcName}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-mono text-gray-700">
                  {s.quantity} <span className="text-gray-400 text-xs">{s.unit}</span>
                </p>
                {s.daysRemaining !== null && s.daysRemaining < 7 && (
                  <p className="text-xs text-red-500">~{s.daysRemaining}d left</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!loading && (
        <div className="px-5 py-2 border-t border-gray-50">
          <SourceBadge source={source} />
        </div>
      )}
    </div>
  );
}

// ── Chat message renderer ─────────────────────────────────────────────────────

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  if (message.loading) {
    return (
      <div className="flex items-start gap-3">
        <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
          <Bot className="w-4 h-4 text-blue-600" />
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
            <span className="text-sm text-gray-400">Checking database…</span>
          </div>
        </div>
      </div>
    );
  }

  if (isUser) {
    return (
      <div className="flex items-start gap-3 flex-row-reverse">
        <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0 mt-0.5">
          <User className="w-4 h-4 text-white" />
        </div>
        <div className="bg-blue-600 text-white rounded-2xl rounded-tr-none px-4 py-3 max-w-[80%]">
          <p className="text-sm">{message.content}</p>
        </div>
      </div>
    );
  }

  // Parse markdown-lite for assistant messages
  const lines = message.content.split("\n");

  return (
    <div className="flex items-start gap-3">
      <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Bot className="w-4 h-4 text-blue-600" />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm max-w-[90%]">
          <div className="space-y-1">
            {lines.map((line, i) => {
              if (!line.trim()) return <div key={i} className="h-1" />;
              // Bold **text**
              const parts = line.split(/(\*\*[^*]+\*\*)/g);
              const rendered = parts.map((part, j) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                  return <strong key={j}>{part.slice(2, -2)}</strong>;
                }
                return <span key={j}>{part}</span>;
              });
              // Heading line
              if (line.startsWith("**") && !line.startsWith("  ")) {
                return <p key={i} className="text-sm font-semibold text-gray-800">{rendered}</p>;
              }
              // Indented item
              if (line.startsWith("  •") || line.startsWith("  •") || line.startsWith("  🔴") ||
                line.startsWith("  🟡") || line.startsWith("  🟠") || line.startsWith("  ✅") ||
                line.startsWith("  ❌") || line.match(/^\s+\d+\./)) {
                return <p key={i} className="text-sm text-gray-700 pl-3">{rendered}</p>;
              }
              return <p key={i} className="text-sm text-gray-700">{rendered}</p>;
            })}
          </div>
        </div>

        {/* Tool citations */}
        {message.toolsUsed && message.toolsUsed.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pl-0">
            {message.toolsUsed.map((tool) => (
              <span key={tool} className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-full">
                <Database className="w-2.5 h-2.5" />
                {tool.replace(/_/g, " ")}
              </span>
            ))}
          </div>
        )}
        {message.groundedOn && message.groundedOn.length > 0 && (
          <div className="pl-0">
            <details className="text-xs text-gray-400 group">
              <summary className="cursor-pointer hover:text-gray-600 flex items-center gap-1 list-none">
                <Info className="w-3 h-3" /> Data sources
              </summary>
              <ul className="mt-1 pl-3 space-y-0.5">
                {message.groundedOn.map((src, i) => (
                  <li key={i} className="text-gray-400">{src}</li>
                ))}
              </ul>
            </details>
          </div>
        )}
        <p className="text-xs text-gray-300 pl-0">
          {new Date(message.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function AshacopilotPage() {
  const { data: session } = useSession();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Namaste! 👋 I'm your ASHA Copilot. I can help you with:\n\n• **High-risk patients** needing urgent attention\n• **Follow-ups due today** and missed visits\n• **Medicine stock alerts** at your PHC\n• **Visit priority** suggestions\n\nAsk me anything — every answer is backed by real patient data.",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [query, setQuery] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Load dashboard ────────────────────────────────────────────────────────
  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    try {
      const res = await fetch("/api/v1/copilot/dashboard");
      if (res.ok) setDashboard(await res.json());
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  // ── Auto-scroll chat ──────────────────────────────────────────────────────
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Send query ────────────────────────────────────────────────────────────
  async function sendQuery(text: string) {
    if (!text.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    const loadingMsg: ChatMessage = {
      id: "loading",
      role: "assistant",
      content: "",
      loading: true,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);
    setQuery("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/v1/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text }),
      });

      const data = res.ok ? await res.json() : null;

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data?.content ?? "Sorry, I couldn't process that query. Please try again.",
        toolsUsed: data?.toolsUsed ?? [],
        groundedOn: data?.groundedOn ?? [],
        timestamp: data?.timestamp ?? new Date().toISOString(),
      };

      setMessages((prev) => prev.filter((m) => m.id !== "loading").concat(assistantMsg));

      // Refresh dashboard if data may have changed
      if (data?.toolsUsed?.some((t: string) => t.startsWith("get_"))) {
        loadDashboard();
      }
    } catch {
      setMessages((prev) =>
        prev.filter((m) => m.id !== "loading").concat({
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Network error — please check your connection and try again.",
          timestamp: new Date().toISOString(),
        })
      );
    } finally {
      setChatLoading(false);
      inputRef.current?.focus();
    }
  }

  const totalAlerts =
    (dashboard?.highRisk.count ?? 0) +
    (dashboard?.dueFollowups.count ?? 0) +
    (dashboard?.missedFollowups.count ?? 0) +
    (dashboard?.stock.count ?? 0);

  return (
    <div className="space-y-6">
      {/* ── Safety disclaimer ──────────────────────────────────────────────── */}
      <DisclaimerBanner
        text="This copilot surfaces real patient data to support your decision-making. It does not diagnose, prescribe, or replace clinical judgment. All medical decisions remain solely the responsibility of the qualified clinician."
      />

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-blue-600" />
            ASHA Copilot
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            AI-powered daily workflow — {session?.user?.name}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {totalAlerts > 0 && (
            <span className="bg-red-100 text-red-700 text-sm font-semibold px-3 py-1 rounded-full border border-red-200">
              {totalAlerts} items need attention
            </span>
          )}
          <button
            onClick={loadDashboard}
            disabled={dashLoading}
            className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 transition-colors"
            title="Refresh dashboard"
          >
            <RefreshCw className={cn("w-4 h-4 text-gray-500", dashLoading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* ── Dashboard grid ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Summary stat pills */}
        {[
          {
            label: "High Priority",
            count: dashboard?.highRisk.count ?? 0,
            icon: AlertTriangle,
            color: "text-red-600 bg-red-50 border-red-100",
          },
          {
            label: "Follow-ups Due",
            count: dashboard?.dueFollowups.count ?? 0,
            icon: Clock,
            color: "text-blue-600 bg-blue-50 border-blue-100",
          },
          {
            label: "Missed",
            count: dashboard?.missedFollowups.count ?? 0,
            icon: XCircle,
            color: "text-orange-600 bg-orange-50 border-orange-100",
          },
          {
            label: "Stock Alerts",
            count: dashboard?.stock.count ?? 0,
            icon: Package,
            color: "text-amber-600 bg-amber-50 border-amber-100",
          },
        ].map(({ label, count, icon: Icon, color }) => (
          <div
            key={label}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-xl border",
              color
            )}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            <div>
              <p className={cn("text-2xl font-bold tabular-nums leading-none", dashLoading ? "opacity-30" : "")}>
                {dashLoading ? "—" : count}
              </p>
              <p className="text-xs font-medium opacity-80">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Two-column layout: panels + chat ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ── Left: detail panels ──────────────────────────────────────────── */}
        <div className="space-y-5">
          <HighRiskPanel
            data={dashboard?.highRisk.data ?? []}
            count={dashboard?.highRisk.count ?? 0}
            source={dashboard?.highRisk.source ?? ""}
            loading={dashLoading}
          />

          <FollowupsPanel
            title="Follow-ups Due Today"
            icon={Clock}
            color="bg-blue-50"
            data={dashboard?.dueFollowups.data ?? []}
            count={dashboard?.dueFollowups.count ?? 0}
            source={dashboard?.dueFollowups.source ?? ""}
            loading={dashLoading}
          />

          <FollowupsPanel
            title="Missed Follow-ups"
            icon={XCircle}
            color="bg-orange-50"
            data={(dashboard?.missedFollowups.data ?? []) as DueFollowup[]}
            count={dashboard?.missedFollowups.count ?? 0}
            source={dashboard?.missedFollowups.source ?? ""}
            loading={dashLoading}
          />

          <StockPanel
            data={dashboard?.stock.data ?? []}
            count={dashboard?.stock.count ?? 0}
            source={dashboard?.stock.source ?? ""}
            loading={dashLoading}
          />

          {dashboard && (
            <p className="text-xs text-gray-300 text-right">
              Dashboard as of {formatDateTime(dashboard.fetchedAt)}
            </p>
          )}
        </div>

        {/* ── Right: AI chat ────────────────────────────────────────────────── */}
        <div className="flex flex-col bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
          style={{ minHeight: "600px", maxHeight: "85vh" }}>

          {/* Chat header */}
          <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-gray-100 bg-gradient-to-r from-blue-600 to-blue-700 text-white flex-shrink-0">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">ASHA Copilot Assistant</p>
              <p className="text-xs text-blue-200">Answers backed by real patient data</p>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.map((msg) => (
              <ChatBubble key={msg.id} message={msg} />
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Suggested queries */}
          {messages.length <= 2 && (
            <div className="px-4 pb-2 flex-shrink-0">
              <p className="text-xs text-gray-400 mb-2">Try asking:</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUERIES.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendQuery(q)}
                    className="text-xs bg-blue-50 text-blue-600 border border-blue-100 px-3 py-1.5 rounded-full hover:bg-blue-100 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => { e.preventDefault(); sendQuery(query); }}
            className="flex items-center gap-2 px-4 py-3 border-t border-gray-100 flex-shrink-0 bg-gray-50"
          >
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about patients, follow-ups, or medicines…"
              disabled={chatLoading}
              className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 placeholder-gray-400"
            />
            <button
              type="submit"
              disabled={chatLoading || !query.trim()}
              className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 disabled:opacity-40 transition-colors flex-shrink-0"
            >
              {chatLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
