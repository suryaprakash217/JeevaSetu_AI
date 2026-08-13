"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useAppStore } from "@/lib/store/app-store";
import {
  Users, Plus, Package, Bell, ChevronRight, Clock,
  AlertTriangle, CheckCircle, WifiOff, Sparkles, ArrowRight, FlaskConical, Stethoscope,
} from "lucide-react";
import { formatDate } from "@/lib/utils/helpers";
import type { SeverityLevel } from "@/lib/risk/severity-levels";
import { cn } from "@/lib/utils/helpers";

interface PatientSummary {
  id: string;
  name: string;
  village: string;
  chronicConditions: string[];
  _count: { triageSessions: number; followupReminders: number };
}

interface RecentTriage {
  id: string;
  severity: SeverityLevel;
  symptomsRaw: string;
  createdAt: string;
  escalationRequired: boolean;
}

const SEVERITY_BADGE: Record<SeverityLevel, string> = {
  GREEN: "bg-green-100 text-green-800",
  YELLOW: "bg-yellow-100 text-yellow-800",
  RED: "bg-red-100 text-red-800",
};

export default function WorkerDashboard() {
  const { data: session } = useSession();
  const { offlineQueue, isOnline } = useAppStore();
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [recentTriages, setRecentTriages] = useState<RecentTriage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [pRes, tRes] = await Promise.all([
          fetch("/api/v1/patients?limit=10"),
          fetch("/api/v1/triage?limit=5"),
        ]);
        if (pRes.ok) setPatients((await pRes.json()).patients ?? []);
        if (tRes.ok) setRecentTriages((await tRes.json()).sessions ?? []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Worker Dashboard</h1>
          <p className="text-sm text-gray-500">Welcome, {session?.user?.name}</p>
        </div>
        {!isOnline && (
          <span className="flex items-center gap-1.5 bg-orange-100 text-orange-700 text-xs font-medium px-3 py-1.5 rounded-full">
            <WifiOff className="w-3.5 h-3.5" />
            Offline ({offlineQueue.length} pending)
          </span>
        )}
      </div>

      {/* ASHA Copilot banner */}
      <Link
        href="/worker/copilot"
        className="flex items-center gap-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-5 py-4 rounded-2xl shadow-sm hover:opacity-95 transition-opacity group"
      >
        <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-sm">ASHA Copilot</p>
          <p className="text-xs text-blue-200">
            AI daily workflow — high-risk patients, follow-ups, stock alerts
          </p>
        </div>
        <ArrowRight className="w-5 h-5 text-blue-200 group-hover:translate-x-1 transition-transform" />
      </Link>

      {/* Quick-action cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { href: "/worker/register", icon: Plus, label: "Register Patient", color: "bg-blue-600 text-white" },
          { href: "/patient", icon: Bell, label: "New Triage", color: "bg-red-500 text-white" },
          { href: "/worker/consult", icon: Stethoscope, label: "Queue", color: "bg-teal-600 text-white" },
          { href: "/worker/stock", icon: FlaskConical, label: "Stock", color: "bg-amber-600 text-white" },
          { href: "/worker/copilot", icon: Sparkles, label: "Copilot", color: "bg-purple-600 text-white" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-2 p-4 rounded-2xl font-medium text-sm shadow-sm hover:opacity-90 transition-opacity tap-target",
              item.color
            )}
          >
            <item.icon className="w-7 h-7" />
            {item.label}
          </Link>
        ))}
      </div>

      {/* Recent triages */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Recent Triage Sessions</h2>
          <Link href="/patient" className="text-sm text-blue-600 hover:underline">New triage →</Link>
        </div>
        {loading ? (
          <div className="py-10 text-center text-gray-400">Loading…</div>
        ) : recentTriages.length === 0 ? (
          <div className="py-10 text-center text-gray-400">No sessions yet</div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {recentTriages.map((triage) => (
              <li key={triage.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50">
                <span className={cn("text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0", SEVERITY_BADGE[triage.severity])}>
                  {triage.severity}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-700 truncate">{triage.symptomsRaw}</p>
                  <p className="text-xs text-gray-400">{formatDate(triage.createdAt)}</p>
                </div>
                {triage.escalationRequired && (
                  <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Patient list */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">My Patients ({patients.length})</h2>
          <Link href="/worker/register" className="text-sm text-blue-600 hover:underline">
            <Plus className="w-4 h-4 inline" /> Register
          </Link>
        </div>
        {loading ? (
          <div className="py-10 text-center text-gray-400">Loading…</div>
        ) : patients.length === 0 ? (
          <div className="py-10 text-center text-gray-400">No patients registered yet</div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {patients.map((p) => (
              <li key={p.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50">
                <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold text-sm flex-shrink-0">
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800">{p.name}</p>
                  <p className="text-xs text-gray-400">{p.village}</p>
                </div>
                <div className="text-right text-xs text-gray-400">
                  <p>{p._count.triageSessions} sessions</p>
                  {p.chronicConditions.length > 0 && (
                    <p className="text-purple-600">{p.chronicConditions.length} chronic</p>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
