"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  PhoneCall, Video, Calendar, ArrowLeft, Clock, CheckCircle2,
  Loader2, AlertCircle, AlertTriangle, ChevronRight, MapPin, User, Cpu,
} from "lucide-react";
import { DisclaimerBanner } from "@/components/layout/DisclaimerBanner";
import { TRIAGE_DISCLAIMER } from "@/lib/utils/i18n";
import { formatDateTime, cn } from "@/lib/utils/helpers";
import { useAppStore } from "@/lib/store/app-store";

interface AvailabilitySlot {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  doctor: {
    id: string;
    specialization: string | null;
    user: { name: string | null };
    phc: { name: string; district: string } | null;
  };
}

interface AvailableDoctor {
  id: string;
  specialization: string | null;
  user: { name: string | null };
  phc: { name: string; district: string } | null;
}

type BookingStep = "choose" | "slots" | "confirm" | "confirmed";

const PRIORITY_LABEL: Record<string, { label: string; color: string }> = {
  EMERGENCY: { label: "Emergency", color: "bg-red-100 text-red-800 border-red-200" },
  URGENT: { label: "Urgent", color: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  ROUTINE: { label: "Routine", color: "bg-green-100 text-green-800 border-green-200" },
};

const PROVIDER_BADGE: Record<string, { label: string; color: string }> = {
  granite: { label: "IBM Granite", color: "bg-blue-900 text-blue-100" },
  gemini:  { label: "Gemini",      color: "bg-purple-100 text-purple-800" },
  groq:    { label: "Groq",        color: "bg-orange-100 text-orange-800" },
  mock:    { label: "Mock Mode",   color: "bg-gray-200 text-gray-600" },
};

export default function ConsultPage() {
  const params = useSearchParams();
  const router = useRouter();
  const sessionId = params.get("session");
  const { lastTriageResult } = useAppStore();

  const [step, setStep] = useState<BookingStep>("choose");
  const [loading, setLoading] = useState(false);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [availabilityData, setAvailabilityData] = useState<{
    slots: AvailabilitySlot[];
    availableDoctors: AvailableDoctor[];
  } | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);
  const [consultType, setConsultType] = useState<"video" | "phone" | "phc" | null>(null);
  const [bookedConsultation, setBookedConsultation] = useState<{ id: string; queuePosition: number; priority: string } | null>(null);

  const loadSlots = useCallback(async () => {
    setSlotsLoading(true);
    try {
      const res = await fetch("/api/v1/consult/availability");
      if (res.ok) setAvailabilityData(await res.json());
    } catch {
      setError("Failed to load availability. Please try again.");
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (step === "slots") loadSlots();
  }, [step, loadSlots]);

  async function handleBookSlot(slot: AvailabilitySlot | null, type: "video" | "phone" | "phc") {
    setLoading(true);
    setError(null);
    setConsultType(type);

    try {
      const res = await fetch("/api/v1/consult", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // patientId filled server-side from session (or omit and handle in route)
          patientId: "self",
          triageSessionId: sessionId ?? undefined,
          slotId: slot?.id ?? undefined,
          scheduledAt: slot?.startsAt ?? new Date().toISOString(),
        }),
      });

      if (!res.ok) throw new Error("Booking failed");
      const data = await res.json();
      setBookedConsultation({
        id: data.consultation.id,
        queuePosition: data.consultation.queuePosition,
        priority: data.consultation.priority,
      });
      setSelectedSlot(slot);
      setStep("confirmed");
    } catch {
      setError("Could not complete booking. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // ── Step: Choose consultation type ─────────────────────────────────────────
  if (step === "choose") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/patient" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-xl font-bold text-gray-900">Connect to a Doctor</h1>
        </div>

        <DisclaimerBanner text={TRIAGE_DISCLAIMER.en} />

        <div className="grid gap-4">
          {/* Video consultation */}
          <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-xl"><Video className="w-6 h-6 text-blue-600" /></div>
              <div>
                <h3 className="font-semibold text-gray-900">Video Consultation</h3>
                <p className="text-sm text-gray-500">Connect with a doctor via video call</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm text-gray-500">
              <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> Avg wait: 10–15 min</span>
            </div>
            <button
              onClick={() => { setStep("slots"); setConsultType("video"); }}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition-colors"
            >
              Schedule Video Call
            </button>
          </div>

          {/* Phone consultation */}
          <div className="bg-white border-2 border-green-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-xl"><PhoneCall className="w-6 h-6 text-green-600" /></div>
              <div>
                <h3 className="font-semibold text-gray-900">Phone Consultation</h3>
                <p className="text-sm text-gray-500">Doctor will call you back</p>
              </div>
            </div>
            <div className="text-sm text-gray-500 flex items-center gap-1">
              <Clock className="w-4 h-4" /> Callback in approx. 20 min
            </div>
            <button
              onClick={() => handleBookSlot(null, "phone")}
              disabled={loading}
              className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {loading && consultType === "phone" ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Request Callback
            </button>
          </div>

          {/* PHC visit */}
          <div className="bg-white border-2 border-purple-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-xl"><Calendar className="w-6 h-6 text-purple-600" /></div>
              <div>
                <h3 className="font-semibold text-gray-900">Schedule PHC Visit</h3>
                <p className="text-sm text-gray-500">Book a slot at your nearest Primary Health Centre</p>
              </div>
            </div>
            <button
              onClick={() => { setStep("slots"); setConsultType("phc"); }}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3 rounded-xl transition-colors"
            >
              View Available Slots
            </button>
          </div>
        </div>

        {error && <p className="text-sm text-red-600 text-center">{error}</p>}
        {sessionId && <p className="text-xs text-center text-gray-400">Triage ref: {sessionId}</p>}
      </div>
    );
  }

  // ── Step: Browse slots ──────────────────────────────────────────────────────
  if (step === "slots") {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button onClick={() => setStep("choose")} className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold text-gray-900">
            {consultType === "phc" ? "PHC Appointment Slots" : "Video Consult Slots"}
          </h1>
        </div>

        {slotsLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading availability…
          </div>
        ) : (
          <>
            {/* On-demand doctors */}
            {(availabilityData?.availableDoctors ?? []).length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider">Available Now</h2>
                {availabilityData!.availableDoctors.map((doc) => (
                  <div key={doc.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-semibold flex-shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900">{doc.user.name ?? "Doctor"}</p>
                      {doc.specialization && <p className="text-xs text-gray-500">{doc.specialization}</p>}
                      {doc.phc && (
                        <p className="text-xs text-gray-400 flex items-center gap-1">
                          <MapPin className="w-3 h-3" />{doc.phc.name}, {doc.phc.district}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleBookSlot(null, consultType ?? "video")}
                      disabled={loading}
                      className="text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg disabled:bg-gray-200 flex items-center gap-1"
                    >
                      {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      Book
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Scheduled slots */}
            {(availabilityData?.slots ?? []).length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-gray-600 uppercase tracking-wider">Upcoming Slots</h2>
                {availabilityData!.slots.map((slot) => (
                  <div
                    key={slot.id}
                    onClick={() => setSelectedSlot(slot)}
                    className={cn(
                      "bg-white border-2 rounded-xl p-4 cursor-pointer transition-colors",
                      selectedSlot?.id === slot.id ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:border-blue-300"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{slot.doctor.user.name ?? "Doctor"}</p>
                        {slot.doctor.specialization && <p className="text-xs text-gray-500">{slot.doctor.specialization}</p>}
                        {slot.doctor.phc && (
                          <p className="text-xs text-gray-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3" />{slot.doctor.phc.name}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-800">{formatDateTime(slot.startsAt)}</p>
                        <p className="text-xs text-gray-400">to {new Date(slot.endsAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</p>
                      </div>
                      {selectedSlot?.id === slot.id && <CheckCircle2 className="w-5 h-5 text-blue-600 ml-2" />}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 text-gray-400 bg-white rounded-xl border border-gray-200">
                <Calendar className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p className="font-medium">No upcoming slots available</p>
                <p className="text-sm">Try requesting an on-demand callback instead.</p>
              </div>
            )}

            {selectedSlot && (
              <button
                onClick={() => handleBookSlot(selectedSlot, consultType ?? "video")}
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-4 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                Confirm Appointment
              </button>
            )}
          </>
        )}

        {error && <p className="text-sm text-red-600 text-center">{error}</p>}
      </div>
    );
  }

  // ── Step: Confirmed ─────────────────────────────────────────────────────────
  if (step === "confirmed" && bookedConsultation) {
    const priorityInfo = PRIORITY_LABEL[bookedConsultation.priority] ?? PRIORITY_LABEL.ROUTINE;
    const providerBadge = lastTriageResult?.llmProvider
      ? PROVIDER_BADGE[lastTriageResult.llmProvider]
      : null;

    return (
      <div className="space-y-5">
        <div className="text-center py-6">
          <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Appointment Confirmed</h1>
          <p className="text-gray-500 text-sm mt-1">Your consultation has been scheduled</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Consultation ID</span>
            <span className="text-sm font-mono text-gray-700">{bookedConsultation.id.slice(-8).toUpperCase()}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Queue Position</span>
            <span className="text-sm font-semibold text-gray-900">#{bookedConsultation.queuePosition}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Priority</span>
            <span className={cn("text-xs font-medium px-2 py-1 rounded-full border", priorityInfo.color)}>
              {priorityInfo.label}
            </span>
          </div>
          {selectedSlot && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Scheduled</span>
              <span className="text-sm text-gray-900">{formatDateTime(selectedSlot.startsAt)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Type</span>
            <span className="text-sm text-gray-900 capitalize">{consultType}</span>
          </div>
        </div>

        {/* Triage → Priority chain — show the AI reasoning that drove the priority */}
        {lastTriageResult && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Why this priority was set</p>
            <div className="flex items-center gap-2 flex-wrap">
              {providerBadge && (
                <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1", providerBadge.color)}>
                  <Cpu className="w-3 h-3" />
                  {providerBadge.label}
                </span>
              )}
              <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", {
                "bg-red-100 text-red-800": lastTriageResult.severity === "RED",
                "bg-yellow-100 text-yellow-800": lastTriageResult.severity === "YELLOW",
                "bg-green-100 text-green-800": lastTriageResult.severity === "GREEN",
              })}>
                Triage: {lastTriageResult.severity}
              </span>
              <span className="text-xs text-slate-600">
                → Priority: {bookedConsultation.priority}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {lastTriageResult.rationale?.slice(0, 160)}
              {(lastTriageResult.rationale?.length ?? 0) > 160 ? "…" : ""}
            </p>
          </div>
        )}

        {bookedConsultation.priority === "EMERGENCY" && (
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-red-800">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Emergency Priority</p>
              <p className="text-sm">Your triage result indicates high risk. A clinician will be notified immediately.</p>
            </div>
          </div>
        )}

        {bookedConsultation.priority === "URGENT" && (
          <div className="flex items-start gap-3 bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-yellow-800">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Urgent Priority — Same Day</p>
              <p className="text-sm">Your appointment has been prioritised for today.</p>
            </div>
          </div>
        )}

        <DisclaimerBanner text={TRIAGE_DISCLAIMER.en} />

        <div className="flex gap-3">
          <button
            onClick={() => router.push("/patient")}
            className="flex-1 border-2 border-gray-300 text-gray-700 font-medium py-3 rounded-xl hover:bg-gray-50 transition-colors"
          >
            Back to Home
          </button>
          <Link
            href={`/patient/consult/status?id=${bookedConsultation.id}`}
            className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-xl transition-colors"
          >
            View Status <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return null;
}
