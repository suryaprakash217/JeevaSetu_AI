"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Clock, CheckCircle2, AlertCircle, XCircle,
  Calendar, ChevronRight, Loader2, AlertTriangle,
} from "lucide-react";
import { formatDateTime, cn } from "@/lib/utils/helpers";
import { DisclaimerBanner } from "@/components/layout/DisclaimerBanner";
import { TRIAGE_DISCLAIMER } from "@/lib/utils/i18n";

interface ConsultationDetail {
  id: string;
  status: string;
  priority: string;
  queuePosition: number | null;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  followUpDate: string | null;
  followUpNotes: string | null;
  doctor: {
    user: { name: string | null };
    specialization: string | null;
    phc: { name: string } | null;
  } | null;
  triageSession: {
    severity: string;
    escalationRequired: boolean;
    symptomsRaw: string;
  } | null;
  slot: { startsAt: string; endsAt: string } | null;
}

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bg: string }> = {
  SCHEDULED: { label: "Scheduled", icon: Clock, color: "text-blue-700", bg: "bg-blue-50 border-blue-200" },
  IN_PROGRESS: { label: "In Progress", icon: AlertCircle, color: "text-yellow-700", bg: "bg-yellow-50 border-yellow-200" },
  COMPLETED: { label: "Completed", icon: CheckCircle2, color: "text-green-700", bg: "bg-green-50 border-green-200" },
  CANCELLED: { label: "Cancelled", icon: XCircle, color: "text-gray-600", bg: "bg-gray-50 border-gray-200" },
  NO_SHOW: { label: "Missed", icon: AlertTriangle, color: "text-red-700", bg: "bg-red-50 border-red-200" },
};

const PRIORITY_BADGE: Record<string, string> = {
  EMERGENCY: "bg-red-100 text-red-800",
  URGENT: "bg-yellow-100 text-yellow-800",
  ROUTINE: "bg-green-100 text-green-800",
};

export default function ConsultStatusPage() {
  const params = useSearchParams();
  const consultId = params.get("id");
  const [consultation, setConsultation] = useState<ConsultationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!consultId) { setLoading(false); return; }
    fetch(`/api/v1/consult/${consultId}/status`)
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((d) => setConsultation(d.consultation))
      .catch(() => setError("Could not load consultation details."))
      .finally(() => setLoading(false));
  }, [consultId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-400">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading…
      </div>
    );
  }

  if (error || !consultation) {
    return (
      <div className="space-y-5">
        <Link href="/patient/consult" className="flex items-center gap-2 text-gray-500 hover:text-gray-700">
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
        <div className="text-center py-10 text-gray-400">
          {error ?? "Consultation not found."}
        </div>
      </div>
    );
  }

  const cfg = STATUS_CONFIG[consultation.status] ?? STATUS_CONFIG.SCHEDULED;
  const StatusIcon = cfg.icon;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/patient" className="p-2 rounded-lg hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">Consultation Status</h1>
      </div>

      {/* Status card */}
      <div className={cn("border rounded-2xl p-5 flex items-center gap-4", cfg.bg)}>
        <div className={cn("p-3 rounded-full bg-white/60", cfg.color)}>
          <StatusIcon className="w-7 h-7" />
        </div>
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Current Status</p>
          <p className={cn("text-xl font-bold", cfg.color)}>{cfg.label}</p>
        </div>
        <div className="ml-auto text-right">
          <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full", PRIORITY_BADGE[consultation.priority])}>
            {consultation.priority.charAt(0) + consultation.priority.slice(1).toLowerCase()}
          </span>
          {consultation.queuePosition && (
            <p className="text-xs text-gray-500 mt-1">Queue #{consultation.queuePosition}</p>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100">
        <div className="px-5 py-3.5 flex justify-between text-sm">
          <span className="text-gray-500">Consultation ID</span>
          <span className="font-mono text-gray-700">{consultation.id.slice(-8).toUpperCase()}</span>
        </div>
        {consultation.scheduledAt && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Scheduled</span>
            <span className="text-gray-800">{formatDateTime(consultation.scheduledAt)}</span>
          </div>
        )}
        {consultation.slot && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Slot</span>
            <span className="text-gray-800">{formatDateTime(consultation.slot.startsAt)}</span>
          </div>
        )}
        {consultation.doctor && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Doctor</span>
            <div className="text-right">
              <p className="text-gray-800">{consultation.doctor.user.name ?? "Assigned"}</p>
              {consultation.doctor.specialization && (
                <p className="text-xs text-gray-400">{consultation.doctor.specialization}</p>
              )}
              {consultation.doctor.phc && (
                <p className="text-xs text-gray-400">{consultation.doctor.phc.name}</p>
              )}
            </div>
          </div>
        )}
        {consultation.triageSession && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Triage Severity</span>
            <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", {
              "bg-green-100 text-green-800": consultation.triageSession.severity === "GREEN",
              "bg-yellow-100 text-yellow-800": consultation.triageSession.severity === "YELLOW",
              "bg-red-100 text-red-800": consultation.triageSession.severity === "RED",
            })}>
              {consultation.triageSession.severity}
            </span>
          </div>
        )}
        {consultation.startedAt && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Started</span>
            <span className="text-gray-800">{formatDateTime(consultation.startedAt)}</span>
          </div>
        )}
        {consultation.endedAt && (
          <div className="px-5 py-3.5 flex justify-between text-sm">
            <span className="text-gray-500">Completed</span>
            <span className="text-gray-800">{formatDateTime(consultation.endedAt)}</span>
          </div>
        )}
      </div>

      {/* Follow-up section */}
      {consultation.followUpDate && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-800 font-semibold">
            <Calendar className="w-5 h-5" />
            Follow-up Scheduled
          </div>
          <p className="text-sm text-blue-700">{formatDateTime(consultation.followUpDate)}</p>
          {consultation.followUpNotes && (
            <p className="text-sm text-blue-600 leading-relaxed">{consultation.followUpNotes}</p>
          )}
        </div>
      )}

      <DisclaimerBanner text={TRIAGE_DISCLAIMER.en} />

      <div className="flex gap-3">
        <Link
          href="/patient"
          className="flex-1 text-center border-2 border-gray-300 text-gray-700 font-medium py-3 rounded-xl hover:bg-gray-50 transition-colors"
        >
          Home
        </Link>
        <Link
          href="/patient/consult"
          className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-xl transition-colors"
        >
          New Consultation <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
