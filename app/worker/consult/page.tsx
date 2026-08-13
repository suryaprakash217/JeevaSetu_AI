"use client";

import { useState, useEffect, useCallback, type ElementType, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft, Loader2, RefreshCw, AlertCircle, Clock,
  CheckCircle2, XCircle, AlertTriangle, User, MapPin,
  FileText, CalendarPlus, ChevronDown, ChevronUp, Stethoscope,
  ClipboardList, Activity,
} from "lucide-react";
import { formatDateTime, cn } from "@/lib/utils/helpers";
import { DisclaimerBanner } from "@/components/layout/DisclaimerBanner";

// ─── Types ────────────────────────────────────────────────────────────────────

interface QueueEntry {
  id: string;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  priority: "EMERGENCY" | "URGENT" | "ROUTINE";
  queuePosition: number | null;
  scheduledAt: string | null;
  patient: {
    id: string; name: string; nameGu: string | null;
    village: string; chronicConditions: string[];
    dob: string | null; gender: string | null;
  };
  doctor: { id: string; user: { name: string | null } } | null;
  triageSession: {
    severity: string; escalationRequired: boolean;
    symptomsRaw: string; rationale: string;
  } | null;
  slot: { startsAt: string; endsAt: string } | null;
}

interface QueueStats {
  total: number; emergency: number; urgent: number; routine: number; inProgress: number;
}

interface ClinicianSummary {
  patientSnapshot: { age: string; gender: string; chronicConditions: string[]; village: string };
  reportedSymptoms: { primary: string[]; associated: string[]; duration: string | null; patientReportedSeverity: string | null };
  riskIndicators: string[];
  previousFollowUps: string[];
  triageSummary: string;
  questionsForClinician: string[];
  disclaimer: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PRIORITY_CONFIG: Record<string, { label: string; badge: string; ring: string }> = {
  EMERGENCY: { label: "Emergency", badge: "bg-red-100 text-red-800", ring: "border-l-4 border-red-500" },
  URGENT:    { label: "Urgent",    badge: "bg-yellow-100 text-yellow-800", ring: "border-l-4 border-yellow-400" },
  ROUTINE:   { label: "Routine",   badge: "bg-green-100 text-green-800",  ring: "border-l-4 border-green-400" },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: ElementType }> = {
  SCHEDULED:   { label: "Scheduled",   color: "text-blue-700",  icon: Clock },
  IN_PROGRESS: { label: "In Progress", color: "text-yellow-700", icon: Activity },
  COMPLETED:   { label: "Completed",   color: "text-green-700", icon: CheckCircle2 },
  CANCELLED:   { label: "Cancelled",   color: "text-gray-500",  icon: XCircle },
  NO_SHOW:     { label: "No Show",     color: "text-red-600",   icon: AlertTriangle },
};

const SEVERITY_BADGE: Record<string, string> = {
  GREEN:  "bg-green-100 text-green-800",
  YELLOW: "bg-yellow-100 text-yellow-800",
  RED:    "bg-red-100 text-red-800",
};

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function WorkerConsultPage() {
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<QueueEntry | null>(null);

  // Clinician summary panel state
  const [summary, setSummary] = useState<ClinicianSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Status update state
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [notes, setNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [showNotesForm, setShowNotesForm] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/consult/queue");
      if (res.ok) {
        const data = await res.json();
        setQueue(data.queue ?? []);
        setStats(data.stats ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  async function loadSummary(consultId: string) {
    setSummaryLoading(true);
    setSummaryError(null);
    setSummary(null);
    try {
      const res = await fetch(`/api/v1/consult/${consultId}/summary`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setSummary(data.summary);
    } catch {
      setSummaryError("Could not generate AI summary. Triage data may be unavailable.");
    } finally {
      setSummaryLoading(false);
    }
  }

  function selectEntry(entry: QueueEntry) {
    setSelected(entry);
    setSummary(null);
    setNotes("");
    setFollowUpDate("");
    setFollowUpNotes("");
    setShowNotesForm(false);
    setSaveSuccess(false);
  }

  async function updateStatus(status: string) {
    if (!selected) return;
    setStatusUpdating(true);
    try {
      await fetch(`/api/v1/consult/${selected.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await loadQueue();
      setSelected((prev) => prev ? { ...prev, status: status as QueueEntry["status"] } : null);
    } finally {
      setStatusUpdating(false);
    }
  }

  async function saveNotes() {
    if (!selected) return;
    setStatusUpdating(true);
    setSaveSuccess(false);
    try {
      await fetch(`/api/v1/consult/${selected.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consultationNotes: notes || undefined,
          followUpDate: followUpDate ? new Date(followUpDate).toISOString() : undefined,
          followUpNotes: followUpNotes || undefined,
        }),
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } finally {
      setStatusUpdating(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Clinician safety notice */}
      <DisclaimerBanner
        text="AI pre-consultation briefings summarise patient-reported data only. They do not constitute a diagnosis. All clinical decisions are the sole responsibility of the qualified clinician."
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/worker" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Teleconsultation Queue</h1>
            <p className="text-sm text-gray-500">Today's consultations — sorted by priority</p>
          </div>
        </div>
        <button
          onClick={loadQueue}
          disabled={loading}
          className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 border border-gray-200 rounded-lg px-3 py-1.5 bg-white hover:bg-gray-50 transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-gray-900" },
            { label: "Emergency", value: stats.emergency, color: "text-red-700" },
            { label: "Urgent", value: stats.urgent, color: "text-yellow-700" },
            { label: "Routine", value: stats.routine, color: "text-green-700" },
            { label: "Active", value: stats.inProgress, color: "text-blue-700" },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-gray-200 rounded-xl p-3 text-center">
              <p className={cn("text-2xl font-bold", s.color)}>{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-5 gap-5">
        {/* Queue list — left panel */}
        <div className="lg:col-span-2 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading queue…
            </div>
          ) : queue.length === 0 ? (
            <div className="text-center py-16 text-gray-400 bg-white rounded-xl border border-gray-200">
              <ClipboardList className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p className="font-medium">No consultations today</p>
            </div>
          ) : (
            queue.map((entry) => {
              const p = PRIORITY_CONFIG[entry.priority] ?? PRIORITY_CONFIG.ROUTINE;
              const s = STATUS_CONFIG[entry.status] ?? STATUS_CONFIG.SCHEDULED;
              const SIcon = s.icon;
              return (
                <button
                  key={entry.id}
                  onClick={() => selectEntry(entry)}
                  className={cn(
                    "w-full text-left bg-white rounded-xl border shadow-sm p-4 transition-all hover:shadow-md",
                    p.ring,
                    selected?.id === entry.id ? "ring-2 ring-blue-500 ring-offset-1" : ""
                  )}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {entry.queuePosition && (
                          <span className="text-xs font-bold text-gray-400">#{entry.queuePosition}</span>
                        )}
                        <p className="font-semibold text-gray-900 truncate">{entry.patient.name}</p>
                      </div>
                      <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />{entry.patient.village}
                      </p>
                    </div>
                    <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0", p.badge)}>
                      {p.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className={cn("flex items-center gap-1 font-medium", s.color)}>
                      <SIcon className="w-3.5 h-3.5" /> {s.label}
                    </span>
                    {entry.triageSession && (
                      <span className={cn("px-1.5 py-0.5 rounded text-xs font-semibold", SEVERITY_BADGE[entry.triageSession.severity])}>
                        {entry.triageSession.severity}
                      </span>
                    )}
                    {entry.scheduledAt && (
                      <span className="text-gray-400">{new Date(entry.scheduledAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                    )}
                  </div>

                  {entry.patient.chronicConditions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {entry.patient.chronicConditions.slice(0, 2).map((c) => (
                        <span key={c} className="text-xs bg-purple-50 text-purple-700 rounded px-1.5 py-0.5">{c}</span>
                      ))}
                      {entry.patient.chronicConditions.length > 2 && (
                        <span className="text-xs text-gray-400">+{entry.patient.chronicConditions.length - 2} more</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Detail + Summary panel — right panel */}
        <div className="lg:col-span-3">
          {!selected ? (
            <div className="flex flex-col items-center justify-center py-24 text-gray-400 bg-white rounded-xl border border-gray-200">
              <Stethoscope className="w-12 h-12 mb-3 text-gray-300" />
              <p className="font-medium text-gray-500">Select a consultation from the queue</p>
              <p className="text-sm">Patient details and AI summary will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Patient header */}
              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-lg flex-shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-bold text-gray-900">{selected.patient.name}</h2>
                    {selected.patient.nameGu && (
                      <p className="text-sm text-gray-500">{selected.patient.nameGu}</p>
                    )}
                    <div className="flex flex-wrap gap-3 mt-1 text-sm text-gray-500">
                      <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{selected.patient.village}</span>
                      {selected.patient.gender && <span>· {selected.patient.gender}</span>}
                      {selected.patient.dob && (
                        <span>· {Math.floor((Date.now() - new Date(selected.patient.dob).getTime()) / 3.156e10)} yrs</span>
                      )}
                    </div>
                    {selected.patient.chronicConditions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {selected.patient.chronicConditions.map((c) => (
                          <span key={c} className="text-xs bg-purple-50 text-purple-700 border border-purple-200 rounded-full px-2 py-0.5">{c}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={cn("text-xs font-semibold px-2.5 py-1 rounded-full", PRIORITY_CONFIG[selected.priority].badge)}>
                      {PRIORITY_CONFIG[selected.priority].label}
                    </span>
                    <p className="text-xs text-gray-400 mt-1">{selected.id.slice(-8).toUpperCase()}</p>
                  </div>
                </div>

                {/* Status actions */}
                <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap gap-2">
                  {selected.status === "SCHEDULED" && (
                    <button
                      onClick={() => updateStatus("IN_PROGRESS")}
                      disabled={statusUpdating}
                      className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-60 flex items-center gap-1.5"
                    >
                      {statusUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
                      Start Consultation
                    </button>
                  )}
                  {selected.status === "IN_PROGRESS" && (
                    <button
                      onClick={() => updateStatus("COMPLETED")}
                      disabled={statusUpdating}
                      className="text-sm bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-60 flex items-center gap-1.5"
                    >
                      {statusUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      Mark Completed
                    </button>
                  )}
                  {(selected.status === "SCHEDULED" || selected.status === "IN_PROGRESS") && (
                    <>
                      <button
                        onClick={() => updateStatus("NO_SHOW")}
                        disabled={statusUpdating}
                        className="text-sm border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-lg font-medium disabled:opacity-60"
                      >
                        No Show
                      </button>
                      <button
                        onClick={() => updateStatus("CANCELLED")}
                        disabled={statusUpdating}
                        className="text-sm border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-lg font-medium disabled:opacity-60"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowNotesForm(!showNotesForm)}
                    className="ml-auto text-sm border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-lg font-medium flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    {showNotesForm ? "Hide Notes" : "Add Notes / Follow-up"}
                    {showNotesForm ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {/* Notes + follow-up form */}
                {showNotesForm && (
                  <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Clinical Notes
                        <span className="ml-1 text-xs font-normal text-gray-400">(clinician responsibility — not visible to patient)</span>
                      </label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={4}
                        placeholder="Document observations, examination findings, and clinical decisions here…"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:border-blue-400"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          <CalendarPlus className="w-4 h-4" /> Follow-up Date
                        </label>
                        <input
                          type="datetime-local"
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Follow-up Notes</label>
                        <input
                          type="text"
                          value={followUpNotes}
                          onChange={(e) => setFollowUpNotes(e.target.value)}
                          placeholder="e.g. Review BP readings in 2 weeks"
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={saveNotes}
                        disabled={statusUpdating}
                        className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-medium disabled:opacity-60 flex items-center gap-1.5"
                      >
                        {statusUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        Save
                      </button>
                      {saveSuccess && (
                        <span className="text-sm text-green-700 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Saved
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Triage data */}
              {selected.triageSession && (
                <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-gray-900">Triage Data</h3>
                    <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", SEVERITY_BADGE[selected.triageSession.severity])}>
                      {selected.triageSession.severity}
                    </span>
                  </div>
                  {selected.triageSession.escalationRequired && (
                    <div className="flex items-center gap-2 text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      Escalation flag raised by triage system
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Patient Reported</p>
                    <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3 leading-relaxed">
                      "{selected.triageSession.symptomsRaw}"
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Triage Rationale</p>
                    <p className="text-sm text-gray-700 leading-relaxed">{selected.triageSession.rationale}</p>
                  </div>
                </div>
              )}

              {/* AI Clinician Summary */}
              <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center">
                      <Stethoscope className="w-4 h-4 text-blue-700" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 text-sm">AI Pre-Consultation Briefing</h3>
                      <p className="text-xs text-gray-400">Generated from reported symptoms — not a diagnosis</p>
                    </div>
                  </div>
                  {!summary && !summaryLoading && (
                    <button
                      onClick={() => loadSummary(selected.id)}
                      className="text-sm bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg font-medium"
                    >
                      Generate
                    </button>
                  )}
                  {summaryLoading && (
                    <span className="flex items-center gap-1.5 text-sm text-gray-500">
                      <Loader2 className="w-4 h-4 animate-spin" /> Generating…
                    </span>
                  )}
                </div>

                {summaryError && (
                  <div className="px-5 py-4 text-sm text-red-600 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {summaryError}
                  </div>
                )}

                {summary && (
                  <div className="p-5 space-y-5">
                    {/* Disclaimer — always first, most prominent */}
                    <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800 text-xs leading-relaxed">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      {summary.disclaimer}
                    </div>

                    {/* Patient snapshot */}
                    <SummarySection title="Patient Information">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                        <dt className="text-gray-500">Age</dt><dd className="text-gray-800">{summary.patientSnapshot.age}</dd>
                        <dt className="text-gray-500">Gender</dt><dd className="text-gray-800">{summary.patientSnapshot.gender}</dd>
                        <dt className="text-gray-500">Village</dt><dd className="text-gray-800">{summary.patientSnapshot.village}</dd>
                        <dt className="text-gray-500">Chronic Conditions</dt>
                        <dd className="text-gray-800">
                          {summary.patientSnapshot.chronicConditions.length > 0
                            ? summary.patientSnapshot.chronicConditions.join(", ")
                            : "None recorded"}
                        </dd>
                      </dl>
                    </SummarySection>

                    {/* Reported symptoms */}
                    <SummarySection title="Reported Symptoms">
                      <div className="space-y-2 text-sm">
                        <div>
                          <span className="text-gray-500">Primary: </span>
                          <span className="text-gray-800">{summary.reportedSymptoms.primary.join(", ") || "—"}</span>
                        </div>
                        {summary.reportedSymptoms.associated.length > 0 && (
                          <div>
                            <span className="text-gray-500">Associated: </span>
                            <span className="text-gray-800">{summary.reportedSymptoms.associated.join(", ")}</span>
                          </div>
                        )}
                        {summary.reportedSymptoms.duration && (
                          <div>
                            <span className="text-gray-500">Duration: </span>
                            <span className="text-gray-800">{summary.reportedSymptoms.duration}</span>
                          </div>
                        )}
                        {summary.reportedSymptoms.patientReportedSeverity && (
                          <div>
                            <span className="text-gray-500">Patient-reported severity: </span>
                            <span className="text-gray-800 capitalize">{summary.reportedSymptoms.patientReportedSeverity}</span>
                          </div>
                        )}
                      </div>
                    </SummarySection>

                    {/* Risk indicators */}
                    {summary.riskIndicators.length > 0 && (
                      <SummarySection title="Risk Indicators">
                        <ul className="space-y-1.5">
                          {summary.riskIndicators.map((r, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-orange-400 mt-1.5 flex-shrink-0" />
                              {r}
                            </li>
                          ))}
                        </ul>
                      </SummarySection>
                    )}

                    {/* Previous follow-ups */}
                    {summary.previousFollowUps.length > 0 && (
                      <SummarySection title="Previous Follow-ups">
                        <ul className="space-y-1.5">
                          {summary.previousFollowUps.map((f, i) => (
                            <li key={i} className="text-sm text-gray-700">{f}</li>
                          ))}
                        </ul>
                      </SummarySection>
                    )}

                    {/* AI triage summary */}
                    <SummarySection title="AI Triage Summary">
                      <p className="text-sm text-gray-700 leading-relaxed italic">"{summary.triageSummary}"</p>
                      <p className="text-xs text-gray-400 mt-2">AI-generated from patient-reported data only. Clinician judgment supersedes this summary.</p>
                    </SummarySection>

                    {/* Questions for clinician */}
                    {summary.questionsForClinician.length > 0 && (
                      <SummarySection title="Questions Requiring Clinician Attention">
                        <ol className="space-y-2">
                          {summary.questionsForClinician.map((q, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-gray-800">
                              <span className="flex-shrink-0 w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold mt-0.5">
                                {i + 1}
                              </span>
                              {q}
                            </li>
                          ))}
                        </ol>
                      </SummarySection>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Sub-component ────────────────────────────────────────────────────────────

function SummarySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{title}</h4>
      <div className="bg-gray-50 rounded-lg p-3">{children}</div>
    </div>
  );
}
