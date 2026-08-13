"use client";

import { useEffect, useRef, type ElementType } from "react";
import { AlertCircle, AlertTriangle, Info, Package, Clock, MapPin, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/helpers";

export type AlertSeverity = "RED" | "YELLOW" | "GREEN" | "STOCK" | "FOLLOWUP" | "INFO";

export interface CommandAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  district: string;
  location?: string;
  action: string;
  timestamp: string;
  isNew?: boolean;
}

const ALERT_CONFIG: Record<AlertSeverity, {
  bg: string;
  border: string;
  badge: string;
  icon: ElementType;
  label: string;
  pulse: boolean;
}> = {
  RED: {
    bg: "bg-red-950/60",
    border: "border-red-700",
    badge: "bg-red-600 text-white",
    icon: AlertCircle,
    label: "RED ALERT",
    pulse: true,
  },
  YELLOW: {
    bg: "bg-yellow-950/50",
    border: "border-yellow-700",
    badge: "bg-yellow-500 text-black",
    icon: AlertTriangle,
    label: "ALERT",
    pulse: false,
  },
  GREEN: {
    bg: "bg-slate-800/60",
    border: "border-slate-600",
    badge: "bg-green-700 text-white",
    icon: Info,
    label: "INFO",
    pulse: false,
  },
  STOCK: {
    bg: "bg-orange-950/50",
    border: "border-orange-700",
    badge: "bg-orange-500 text-white",
    icon: Package,
    label: "STOCK",
    pulse: false,
  },
  FOLLOWUP: {
    bg: "bg-purple-950/50",
    border: "border-purple-700",
    badge: "bg-purple-600 text-white",
    icon: Clock,
    label: "FOLLOW-UP",
    pulse: false,
  },
  INFO: {
    bg: "bg-slate-800/60",
    border: "border-slate-600",
    badge: "bg-slate-500 text-white",
    icon: Info,
    label: "INFO",
    pulse: false,
  },
};

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export function AlertCard({ alert }: { alert: CommandAlert }) {
  const cfg = ALERT_CONFIG[alert.severity];
  const Icon = cfg.icon;

  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 transition-all",
        cfg.bg,
        cfg.border,
        alert.isNew && "ring-1 ring-white/20"
      )}
    >
      <div className="flex items-start gap-3">
        {/* Severity badge */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1.5 pt-0.5">
          <div className={cn("px-1.5 py-0.5 rounded text-xs font-black tracking-wider flex items-center gap-1", cfg.badge)}>
            {cfg.pulse && (
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse flex-shrink-0" />
            )}
            {cfg.label}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm leading-tight">{alert.title}</p>
          <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {alert.district}
              {alert.location && ` · ${alert.location}`}
            </span>
            <span className="text-slate-500">{timeAgo(alert.timestamp)}</span>
          </div>
          {alert.detail && (
            <p className="text-slate-300 text-xs mt-1.5 leading-relaxed line-clamp-2">{alert.detail}</p>
          )}
          <div className="flex items-center gap-1.5 mt-2">
            <ChevronRight className="w-3 h-3 text-slate-500 flex-shrink-0" />
            <p className="text-xs font-medium text-blue-300">{alert.action}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AlertPanelProps {
  alerts: CommandAlert[];
  maxHeight?: number;
}

export function RealTimeAlertPanel({ alerts, maxHeight = 620 }: AlertPanelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const prevCount = useRef(alerts.length);

  // Scroll to top when new alerts arrive
  useEffect(() => {
    if (alerts.length > prevCount.current && listRef.current) {
      listRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    prevCount.current = alerts.length;
  }, [alerts.length]);

  const redAlerts = alerts.filter((a) => a.severity === "RED");
  const others = alerts.filter((a) => a.severity !== "RED");

  return (
    <div className="flex flex-col h-full">
      {/* Panel header */}
      <div className="flex items-center justify-between mb-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <h3 className="text-white font-semibold text-sm">Live Alert Feed</h3>
        </div>
        <div className="flex items-center gap-2">
          {redAlerts.length > 0 && (
            <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full font-bold">
              {redAlerts.length} critical
            </span>
          )}
          <span className="text-xs text-slate-500">{alerts.length} total</span>
        </div>
      </div>

      {/* Alert list */}
      <div
        ref={listRef}
        className="space-y-2.5 overflow-y-auto pr-1 flex-1"
        style={{ maxHeight }}
      >
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500">
            <Info className="w-8 h-8 mb-2 text-slate-600" />
            <p className="text-sm">No alerts at this time</p>
            <p className="text-xs text-slate-600 mt-1">System is monitoring all PHCs</p>
          </div>
        ) : (
          alerts.map((alert) => <AlertCard key={alert.id} alert={alert} />)
        )}
      </div>
    </div>
  );
}
