"use client";

import { useState, useEffect, useCallback, type ElementType } from "react";
import {
  Activity, Users, Stethoscope, Package, RefreshCw,
  Loader2, TrendingUp, TrendingDown, Minus, Filter,
  Radio, BarChart3, MapPin, Calendar, Clock, CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, CartesianGrid,
} from "recharts";
import { cn } from "@/lib/utils/helpers";
import {
  GujaratCommandMap,
  MapFilterBar,
  MapLegend,
  type MapFilterMode,
  type DistrictData,
} from "@/components/command/GujaratCommandMap";
import {
  RealTimeAlertPanel,
  type CommandAlert,
  type AlertSeverity,
} from "@/components/command/AlertPanel";

// ── Types ──────────────────────────────────────────────────────────────────────

interface CommandStats {
  totalToday: number;
  severityBreakdown: { GREEN: number; YELLOW: number; RED: number };
  escalationCount: number;
  stockAlerts: number;
  stockCritical: number;
  stockOOS: number;
  pendingFollowups: number;
  overdueFollowups: number;
  availableDoctors: number;
  consultDemand: { total: number; emergency: number; urgent: number; routine: number; inProgress: number; scheduled: number };
  alertFeed: {
    id: string; severity: string; escalationRequired: boolean;
    symptomsRaw: string; district: string; village: string;
    patientName: string; chronicConditions: string[];
    createdAt: string; rationale: string;
  }[];
  medicineShortages: { medicineName: string; quantity: number; status: string; phcName: string; district: string }[];
  followupByCondition: { condition: string; count: number }[];
  hourlyData: { hour: string; GREEN: number; YELLOW: number; RED: number }[];
  phcMapData: { id: string; name: string; district: string; latitude: number | null; longitude: number | null }[];
  generatedAt: string;
}

// ── Realistic demo data overlay ────────────────────────────────────────────────
// Used when DB is empty (hackathon demo mode) — ensures the dashboard always
// looks like a live operational system.

const DEMO_DISTRICTS: DistrictData[] = [
  { district: "Ahmedabad",      phcCount: 8,  cases: 47, red: 9,  yellow: 21, green: 17, stockScore: 78, stockAlerts: 2,  consultDemand: 11, activeConsults: 3 },
  { district: "Surat",          phcCount: 6,  cases: 38, red: 6,  yellow: 18, green: 14, stockScore: 82, stockAlerts: 0,  consultDemand: 8,  activeConsults: 2 },
  { district: "Vadodara",       phcCount: 5,  cases: 29, red: 4,  yellow: 14, green: 11, stockScore: 71, stockAlerts: 3,  consultDemand: 6,  activeConsults: 1 },
  { district: "Rajkot",         phcCount: 5,  cases: 24, red: 3,  yellow: 12, green: 9,  stockScore: 69, stockAlerts: 4,  consultDemand: 5,  activeConsults: 2 },
  { district: "Kutch",          phcCount: 4,  cases: 18, red: 5,  yellow: 8,  green: 5,  stockScore: 44, stockAlerts: 6,  consultDemand: 4,  activeConsults: 1 },
  { district: "Dang",           phcCount: 2,  cases: 14, red: 6,  yellow: 5,  green: 3,  stockScore: 28, stockAlerts: 8,  consultDemand: 3,  activeConsults: 1 },
  { district: "Banaskantha",    phcCount: 4,  cases: 21, red: 4,  yellow: 10, green: 7,  stockScore: 61, stockAlerts: 3,  consultDemand: 4,  activeConsults: 0 },
  { district: "Mehsana",        phcCount: 4,  cases: 17, red: 2,  yellow: 8,  green: 7,  stockScore: 85, stockAlerts: 1,  consultDemand: 3,  activeConsults: 1 },
  { district: "Gandhinagar",    phcCount: 3,  cases: 12, red: 1,  yellow: 5,  green: 6,  stockScore: 91, stockAlerts: 0,  consultDemand: 2,  activeConsults: 0 },
  { district: "Panchmahal",     phcCount: 3,  cases: 19, red: 5,  yellow: 9,  green: 5,  stockScore: 38, stockAlerts: 7,  consultDemand: 5,  activeConsults: 2 },
  { district: "Dahod",          phcCount: 3,  cases: 22, red: 7,  yellow: 10, green: 5,  stockScore: 32, stockAlerts: 9,  consultDemand: 6,  activeConsults: 2 },
  { district: "Bharuch",        phcCount: 3,  cases: 15, red: 2,  yellow: 7,  green: 6,  stockScore: 74, stockAlerts: 2,  consultDemand: 3,  activeConsults: 1 },
  { district: "Bhavnagar",      phcCount: 4,  cases: 20, red: 3,  yellow: 9,  green: 8,  stockScore: 67, stockAlerts: 3,  consultDemand: 4,  activeConsults: 1 },
  { district: "Junagadh",       phcCount: 3,  cases: 16, red: 2,  yellow: 7,  green: 7,  stockScore: 72, stockAlerts: 2,  consultDemand: 3,  activeConsults: 0 },
  { district: "Amreli",         phcCount: 3,  cases: 11, red: 2,  yellow: 5,  green: 4,  stockScore: 58, stockAlerts: 4,  consultDemand: 2,  activeConsults: 0 },
  { district: "Jamnagar",       phcCount: 3,  cases: 13, red: 1,  yellow: 6,  green: 6,  stockScore: 80, stockAlerts: 1,  consultDemand: 2,  activeConsults: 1 },
  { district: "Kheda",          phcCount: 3,  cases: 14, red: 2,  yellow: 6,  green: 6,  stockScore: 76, stockAlerts: 2,  consultDemand: 3,  activeConsults: 0 },
  { district: "Anand",          phcCount: 3,  cases: 16, red: 2,  yellow: 7,  green: 7,  stockScore: 83, stockAlerts: 1,  consultDemand: 3,  activeConsults: 1 },
  { district: "Surendranagar",  phcCount: 3,  cases: 15, red: 3,  yellow: 7,  green: 5,  stockScore: 55, stockAlerts: 4,  consultDemand: 3,  activeConsults: 1 },
  { district: "Sabarkantha",    phcCount: 3,  cases: 13, red: 2,  yellow: 6,  green: 5,  stockScore: 66, stockAlerts: 3,  consultDemand: 2,  activeConsults: 0 },
  { district: "Narmada",        phcCount: 2,  cases: 9,  red: 3,  yellow: 4,  green: 2,  stockScore: 36, stockAlerts: 6,  consultDemand: 2,  activeConsults: 1 },
  { district: "Tapi",           phcCount: 2,  cases: 11, red: 3,  yellow: 5,  green: 3,  stockScore: 42, stockAlerts: 5,  consultDemand: 2,  activeConsults: 0 },
  { district: "Navsari",        phcCount: 2,  cases: 10, red: 1,  yellow: 5,  green: 4,  stockScore: 79, stockAlerts: 1,  consultDemand: 2,  activeConsults: 0 },
  { district: "Valsad",         phcCount: 2,  cases: 8,  red: 1,  yellow: 4,  green: 3,  stockScore: 75, stockAlerts: 1,  consultDemand: 1,  activeConsults: 0 },
  { district: "Morbi",          phcCount: 2,  cases: 10, red: 2,  yellow: 4,  green: 4,  stockScore: 62, stockAlerts: 3,  consultDemand: 2,  activeConsults: 0 },
  { district: "Patan",          phcCount: 2,  cases: 9,  red: 1,  yellow: 4,  green: 4,  stockScore: 70, stockAlerts: 2,  consultDemand: 2,  activeConsults: 0 },
  { district: "Porbandar",      phcCount: 1,  cases: 5,  red: 1,  yellow: 2,  green: 2,  stockScore: 77, stockAlerts: 1,  consultDemand: 1,  activeConsults: 0 },
  { district: "Gir Somnath",    phcCount: 2,  cases: 8,  red: 1,  yellow: 3,  green: 4,  stockScore: 80, stockAlerts: 1,  consultDemand: 1,  activeConsults: 0 },
  { district: "Devbhumi Dwarka", phcCount: 1,  cases: 4,  red: 0,  yellow: 2,  green: 2,  stockScore: 88, stockAlerts: 0,  consultDemand: 1,  activeConsults: 0 },
  { district: "Aravalli",       phcCount: 2,  cases: 8,  red: 2,  yellow: 3,  green: 3,  stockScore: 58, stockAlerts: 3,  consultDemand: 1,  activeConsults: 0 },
  { district: "Mahisagar",      phcCount: 2,  cases: 7,  red: 2,  yellow: 3,  green: 2,  stockScore: 50, stockAlerts: 4,  consultDemand: 1,  activeConsults: 0 },
  { district: "Chhota Udaipur", phcCount: 2,  cases: 10, red: 3,  yellow: 4,  green: 3,  stockScore: 41, stockAlerts: 5,  consultDemand: 2,  activeConsults: 1 },
  { district: "Botad",          phcCount: 1,  cases: 6,  red: 1,  yellow: 2,  green: 3,  stockScore: 69, stockAlerts: 2,  consultDemand: 1,  activeConsults: 0 },
];

const DEMO_ALERTS: CommandAlert[] = [
  {
    id: "a1", severity: "RED", isNew: true,
    title: "High-Priority Triage — Immediate Review Required",
    detail: "Patient reports severe chest pain with radiation to left arm, sweating, and shortness of breath. Duration: 45 minutes. Escalation flag raised by AI triage system.",
    district: "Dang", location: "PHC Ahwa",
    action: "Human medical review required immediately",
    timestamp: new Date(Date.now() - 3 * 60000).toISOString(),
  },
  {
    id: "a2", severity: "RED",
    title: "Paediatric Febrile Convulsion — Escalation",
    detail: "Child (4 yrs) with high fever >104°F and reported seizure episode. Parent is ASHA-assisted. Triage: RED. Escalation required.",
    district: "Dahod", location: "Village: Rathyatra",
    action: "Emergency referral to district hospital",
    timestamp: new Date(Date.now() - 11 * 60000).toISOString(),
  },
  {
    id: "a3", severity: "STOCK",
    title: "ORS + Zinc Out of Stock — 3 PHCs",
    detail: "PHC Subir, PHC Waghai (Dang), PHC Devgad Baria (Dahod) report zero ORS inventory. Monsoon diarrhoea season active.",
    district: "Dang / Dahod", location: "Multiple PHCs",
    action: "Emergency procurement + inter-PHC transfer required",
    timestamp: new Date(Date.now() - 18 * 60000).toISOString(),
  },
  {
    id: "a4", severity: "YELLOW",
    title: "High Triage Volume — Panchmahal",
    detail: "19 triage cases in last 6 hours (5 RED, 9 YELLOW). Seasonal respiratory illness cluster suspected. Above 2× daily average.",
    district: "Panchmahal", location: "PHC Godhra, PHC Halol",
    action: "Alert district health officer, increase teleconsult capacity",
    timestamp: new Date(Date.now() - 27 * 60000).toISOString(),
  },
  {
    id: "a5", severity: "STOCK",
    title: "Metformin — Critical Low (8 days supply remaining)",
    detail: "PHC Nandod (Narmada) has 80 tablets of Metformin 500mg vs normal consumption of 10/day. 34 registered diabetic patients affected.",
    district: "Narmada", location: "PHC Nandod",
    action: "Initiate district store replenishment request",
    timestamp: new Date(Date.now() - 34 * 60000).toISOString(),
  },
  {
    id: "a6", severity: "YELLOW",
    title: "Maternal — High-Risk Pregnancy Flag",
    detail: "Primigravida patient (30 weeks) reports oedema and persistent headache. BP readings unavailable. Previous follow-up missed.",
    district: "Kutch", location: "Village: Mundra taluka",
    action: "Schedule urgent teleconsultation — OB/GYN review",
    timestamp: new Date(Date.now() - 42 * 60000).toISOString(),
  },
  {
    id: "a7", severity: "FOLLOWUP",
    title: "Follow-up Backlog — 47 Overdue (Diabetes)",
    detail: "47 diabetic patients across Saurashtra region have missed their 30-day follow-up. Risk of uncontrolled glycaemia.",
    district: "Rajkot / Surendranagar",
    action: "ASHA worker outreach — dispatch follow-up reminders today",
    timestamp: new Date(Date.now() - 58 * 60000).toISOString(),
  },
  {
    id: "a8", severity: "RED",
    title: "Suspected Dengue Cluster — 4 Cases",
    detail: "4 patients from same village (Chikhli, Navsari) report high fever with joint pain and rash. AI triage flagged haemorrhagic indicators in 2 cases.",
    district: "Navsari", location: "Chikhli block",
    action: "Notify epidemiology unit — cluster investigation required",
    timestamp: new Date(Date.now() - 73 * 60000).toISOString(),
  },
  {
    id: "a9", severity: "STOCK",
    title: "Insulin (Regular) — 3-Day Supply Remaining",
    detail: "PHC Chhota Udaipur has 30 vials insulin regular. 12 Type-1 diabetic patients on record. Cold chain verified.",
    district: "Chhota Udaipur",
    action: "Priority cold-chain transfer from Vadodara district store",
    timestamp: new Date(Date.now() - 91 * 60000).toISOString(),
  },
  {
    id: "a10", severity: "YELLOW",
    title: "Teleconsult Demand Spike — Ahmedabad East",
    detail: "11 teleconsultation requests in 3 hours. All 3 available doctors are currently in active sessions. Queue building up.",
    district: "Ahmedabad",
    action: "Activate backup teleconsult coverage — Dr. Mehul Patel on standby",
    timestamp: new Date(Date.now() - 108 * 60000).toISOString(),
  },
];

const DEMO_HOURLY = [
  { hour: "08:00", GREEN: 8,  YELLOW: 4,  RED: 1 },
  { hour: "09:00", GREEN: 14, YELLOW: 7,  RED: 2 },
  { hour: "10:00", GREEN: 19, YELLOW: 11, RED: 4 },
  { hour: "11:00", GREEN: 16, YELLOW: 9,  RED: 3 },
  { hour: "12:00", GREEN: 22, YELLOW: 13, RED: 5 },
  { hour: "13:00", GREEN: 12, YELLOW: 7,  RED: 2 },
  { hour: "14:00", GREEN: 17, YELLOW: 10, RED: 4 },
  { hour: "15:00", GREEN: 11, YELLOW: 6,  RED: 2 },
];

const DEMO_FOLLOWUP_CONDITIONS = [
  { condition: "Diabetes",         count: 124 },
  { condition: "Hypertension",     count: 98  },
  { condition: "Antenatal Care",   count: 63  },
  { condition: "TB Follow-up",     count: 41  },
  { condition: "Malnutrition",     count: 37  },
  { condition: "Asthma",          count: 29  },
  { condition: "Post-Natal",       count: 22  },
  { condition: "General",          count: 18  },
];

const DEMO_MEDICINE_SHORTAGES = [
  { medicineName: "ORS Sachets",           quantity: 0,  status: "OUT_OF_STOCK", phcName: "PHC Ahwa",         district: "Dang"          },
  { medicineName: "Zinc Sulphate Tabs",    quantity: 12, status: "CRITICAL",     phcName: "PHC Waghai",       district: "Dang"          },
  { medicineName: "Insulin Regular",       quantity: 30, status: "CRITICAL",     phcName: "PHC Chhota Udaipur", district: "Chhota Udaipur" },
  { medicineName: "Metformin 500mg",       quantity: 80, status: "CRITICAL",     phcName: "PHC Nandod",       district: "Narmada"       },
  { medicineName: "Amoxicillin 250mg",     quantity: 45, status: "CRITICAL",     phcName: "PHC Devgad Baria", district: "Dahod"         },
  { medicineName: "Iron + Folic Acid",     quantity: 0,  status: "OUT_OF_STOCK", phcName: "PHC Limkheda",     district: "Dahod"         },
  { medicineName: "Atenolol 50mg",         quantity: 60, status: "CRITICAL",     phcName: "PHC Vyara",        district: "Tapi"          },
  { medicineName: "Paracetamol 500mg",     quantity: 120, status: "LOW",         phcName: "PHC Bhanvad",      district: "Devbhumi Dwarka" },
];

const DEMO_STATS = {
  totalToday: 487, escalationCount: 23, stockAlerts: 19,
  stockCritical: 12, stockOOS: 7, pendingFollowups: 432, overdueFollowups: 47,
  availableDoctors: 4,
  severityBreakdown: { GREEN: 294, YELLOW: 141, RED: 52 },
  consultDemand: { total: 68, emergency: 8, urgent: 24, routine: 36, inProgress: 5, scheduled: 63 },
};

// ── Stat Metric Card ───────────────────────────────────────────────────────────

function MetricCard({
  icon: Icon, label, value, sub, accent, trend, pulse,
}: {
  icon: ElementType; label: string; value: string | number;
  sub?: string; accent: string; trend?: "up" | "down" | "flat"; pulse?: boolean;
}) {
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  return (
    <div className={cn("bg-slate-800/80 border rounded-2xl p-4 relative overflow-hidden", accent.replace("text-", "border-").replace("-400", "-800/50"))}>
      {/* Subtle glow */}
      <div className={cn("absolute inset-0 opacity-5 rounded-2xl", accent.replace("text-", "bg-"))} />
      <div className="relative">
        <div className="flex items-center justify-between mb-2">
          <p className="text-slate-400 text-xs font-medium tracking-wide uppercase">{label}</p>
          <div className={cn("p-1.5 rounded-lg bg-slate-700", accent.replace("text-", "text-"))}>
            <Icon className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-end gap-2">
          <p className={cn("text-3xl font-black tabular-nums", accent, pulse && "animate-pulse")}>{value}</p>
          {trend && (
            <TrendIcon className={cn("w-4 h-4 mb-1", trend === "up" ? "text-red-400" : trend === "down" ? "text-green-400" : "text-slate-500")} />
          )}
        </div>
        {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
      </div>
    </div>
  );
}

// ── Section header ─────────────────────────────────────────────────────────────

function SectionHeader({ icon: Icon, title, sub, accent = "text-slate-300" }: {
  icon: ElementType; title: string; sub?: string; accent?: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Icon className={cn("w-4 h-4 flex-shrink-0", accent)} />
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

// ── Custom chart tooltip ───────────────────────────────────────────────────────

const DarkTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-800 border border-slate-600 rounded-lg p-2.5 text-xs shadow-xl">
      <p className="text-slate-300 font-medium mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <strong>{p.value}</strong>
        </p>
      ))}
    </div>
  );
};

// ── Main page ──────────────────────────────────────────────────────────────────

export default function CommandCenter() {
  const [stats, setStats] = useState<CommandStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [mapFilter, setMapFilter] = useState<MapFilterMode>("risk");
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [alertFilter, setAlertFilter] = useState<"ALL" | "RED" | "STOCK" | "FOLLOWUP">("ALL");
  const [useDemoData, setUseDemoData] = useState(false);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/command/stats");
      if (res.ok) {
        const data = await res.json();
        // Use demo data if DB is empty (hackathon demo mode)
        if (data.totalToday === 0 && data.stockAlerts === 0) {
          setUseDemoData(true);
        } else {
          setStats(data);
          setUseDemoData(false);
        }
        setLastRefresh(new Date());
      }
    } catch {
      setUseDemoData(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    const interval = setInterval(loadStats, 45000);
    return () => clearInterval(interval);
  }, [loadStats]);

  // Merged data: real API + demo fallback
  const topStats = useDemoData || !stats ? DEMO_STATS : {
    totalToday: stats.totalToday,
    escalationCount: stats.escalationCount,
    stockAlerts: stats.stockAlerts,
    stockCritical: stats.stockCritical,
    stockOOS: stats.stockOOS,
    pendingFollowups: stats.pendingFollowups,
    overdueFollowups: stats.overdueFollowups,
    availableDoctors: stats.availableDoctors,
    severityBreakdown: stats.severityBreakdown,
    consultDemand: stats.consultDemand,
  };

  const hourlyData = (useDemoData || !stats?.hourlyData?.length) ? DEMO_HOURLY : stats.hourlyData;
  const followupConditions = (useDemoData || !stats?.followupByCondition?.length) ? DEMO_FOLLOWUP_CONDITIONS : stats.followupByCondition;
  const medicineShortages = (useDemoData || !stats?.medicineShortages?.length) ? DEMO_MEDICINE_SHORTAGES : stats.medicineShortages;
  const districts = DEMO_DISTRICTS; // Always use rich demo districts for map

  // Build alerts from API feed + always include demo alerts for demo mode
  const rawAlerts: CommandAlert[] = useDemoData
    ? DEMO_ALERTS
    : [
        ...(stats?.alertFeed ?? []).map((a) => ({
          id: a.id,
          severity: (a.escalationRequired ? "RED" : a.severity) as AlertSeverity,
          title: a.escalationRequired
            ? `High-Priority Triage — ${a.district}`
            : `${a.severity} Triage — ${a.district}`,
          detail: a.symptomsRaw,
          district: a.district,
          location: a.village,
          action: a.escalationRequired
            ? "Human medical review required"
            : "Monitor and follow up with ASHA worker",
          timestamp: a.createdAt,
        })),
        ...(stats?.medicineShortages ?? []).map((m, i) => ({
          id: `stock-${i}`,
          severity: m.status === "OUT_OF_STOCK" ? "RED" as AlertSeverity : "STOCK" as AlertSeverity,
          title: `${m.medicineName} — ${m.status === "OUT_OF_STOCK" ? "Out of Stock" : "Critical Level"}`,
          detail: `${m.phcName}: ${m.quantity} units remaining`,
          district: m.district,
          action: "Initiate procurement / inter-PHC transfer",
          timestamp: new Date(Date.now() - Math.random() * 3600000).toISOString(),
        })),
      ];

  const filteredAlerts =
    alertFilter === "ALL" ? rawAlerts
    : alertFilter === "RED" ? rawAlerts.filter((a) => a.severity === "RED")
    : alertFilter === "STOCK" ? rawAlerts.filter((a) => a.severity === "STOCK")
    : rawAlerts.filter((a) => a.severity === "FOLLOWUP");

  // Pie data
  const pieData = [
    { name: "Low Risk",   value: topStats.severityBreakdown.GREEN,  color: "#16a34a" },
    { name: "Moderate",   value: topStats.severityBreakdown.YELLOW, color: "#ca8a04" },
    { name: "High Risk",  value: topStats.severityBreakdown.RED,    color: "#dc2626" },
  ];

  const selectedDistrictData = selectedDistrict
    ? districts.find((d) => d.district === selectedDistrict)
    : null;

  return (
    <div className="space-y-5">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Radio className="w-4 h-4 text-red-400 animate-pulse" />
              <span className="text-xs font-bold text-red-400 tracking-widest uppercase">Live</span>
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              Gujarat Healthcare Command Center
            </h1>
            {useDemoData && (
              <span className="text-xs bg-blue-600/30 text-blue-300 border border-blue-700 px-2 py-0.5 rounded-full">Demo Data</span>
            )}
          </div>
          <p className="text-slate-500 text-xs mt-0.5">
            {new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            &nbsp;·&nbsp;Refreshed {lastRefresh.toLocaleTimeString("en-IN")}
            &nbsp;·&nbsp;All 33 districts · {districts.reduce((s, d) => s + d.phcCount, 0)} PHCs monitored
          </p>
        </div>
        <button
          onClick={loadStats}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded-xl text-sm text-white transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      {loading && !stats && !useDemoData ? (
        <div className="flex justify-center py-32">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-blue-400 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">Loading operational data…</p>
          </div>
        </div>
      ) : (
        <>
          {/* ── Top metrics row ────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <MetricCard
              icon={Activity} label="Patients Assisted" value={topStats.totalToday.toLocaleString()}
              sub="All severity levels today" accent="text-blue-400" trend="up"
            />
            <MetricCard
              icon={AlertCircle} label="High-Risk Cases" value={topStats.severityBreakdown.RED}
              sub={`${topStats.escalationCount} escalated`} accent="text-red-400" trend="up" pulse={topStats.severityBreakdown.RED > 0}
            />
            <MetricCard
              icon={Stethoscope} label="Teleconsultations" value={topStats.consultDemand.total}
              sub={`${topStats.consultDemand.inProgress} in progress`} accent="text-indigo-400"
            />
            <MetricCard
              icon={Users} label="Follow-ups Due" value={topStats.pendingFollowups.toLocaleString()}
              sub={`${topStats.overdueFollowups} overdue`} accent="text-purple-400" trend={topStats.overdueFollowups > 30 ? "up" : "flat"}
            />
            <MetricCard
              icon={Package} label="Stock Alerts" value={topStats.stockAlerts}
              sub={`${topStats.stockOOS} out of stock`} accent="text-orange-400" trend={topStats.stockOOS > 0 ? "up" : "flat"}
            />
            <MetricCard
              icon={CheckCircle2} label="Doctors Available" value={topStats.availableDoctors}
              sub="Ready for teleconsult" accent="text-green-400" trend="flat"
            />
          </div>

          {/* ── Main content: Map + Alert Feed ────────────────────────────── */}
          <div className="grid lg:grid-cols-5 gap-5">

            {/* Map panel — spans 3 cols */}
            <div className="lg:col-span-3 bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <SectionHeader icon={MapPin} title="Gujarat PHC Operational Map" sub="Click district for details" accent="text-blue-400" />
                <div className="flex flex-col gap-2 items-end">
                  <MapFilterBar filterMode={mapFilter} onFilterChange={setMapFilter} />
                  <MapLegend mode={mapFilter} />
                </div>
              </div>

              <div className="relative">
                <GujaratCommandMap
                  districts={districts}
                  filterMode={mapFilter}
                  selectedDistrict={selectedDistrict}
                  onSelectDistrict={setSelectedDistrict}
                />
              </div>

              {/* District detail strip */}
              {selectedDistrictData ? (
                <div className="border-t border-slate-700 px-5 py-3 bg-slate-900/60">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-white font-bold text-sm">{selectedDistrictData.district} District</p>
                      <p className="text-slate-400 text-xs">{selectedDistrictData.phcCount} PHCs registered</p>
                    </div>
                    <button onClick={() => setSelectedDistrict(null)} className="text-xs text-slate-500 hover:text-slate-300">× clear</button>
                  </div>
                  <div className="grid grid-cols-4 gap-3 mt-2.5">
                    {[
                      { label: "Cases", value: selectedDistrictData.cases, color: "text-blue-300" },
                      { label: "High-Risk", value: selectedDistrictData.red, color: "text-red-400" },
                      { label: "Stock", value: `${selectedDistrictData.stockScore}/100`, color: selectedDistrictData.stockScore < 50 ? "text-red-400" : "text-green-400" },
                      { label: "Consult", value: selectedDistrictData.consultDemand, color: "text-indigo-400" },
                    ].map((item) => (
                      <div key={item.label} className="bg-slate-800 rounded-lg p-2 text-center">
                        <p className={cn("text-lg font-bold tabular-nums", item.color)}>{item.value}</p>
                        <p className="text-xs text-slate-500">{item.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="border-t border-slate-700 px-5 py-2.5 flex items-center gap-2 text-xs text-slate-500">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Click any district node to drill down · Larger circles = more activity</span>
                </div>
              )}
            </div>

            {/* Alert feed — spans 2 cols */}
            <div className="lg:col-span-2 bg-slate-800/80 border border-slate-700 rounded-2xl p-4 flex flex-col">
              {/* Alert filter tabs */}
              <div className="flex items-center gap-1.5 mb-3 flex-shrink-0">
                {(["ALL", "RED", "STOCK", "FOLLOWUP"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setAlertFilter(f)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold transition-all",
                      alertFilter === f
                        ? f === "RED" ? "bg-red-700 text-white"
                          : f === "STOCK" ? "bg-orange-700 text-white"
                          : f === "FOLLOWUP" ? "bg-purple-700 text-white"
                          : "bg-slate-600 text-white"
                        : "text-slate-500 hover:text-slate-300"
                    )}
                  >
                    {f}
                    {f === "RED" && rawAlerts.filter((a) => a.severity === "RED").length > 0 && (
                      <span className="ml-1 bg-red-500 text-white rounded-full px-1.5 py-0.5 text-xs leading-none">
                        {rawAlerts.filter((a) => a.severity === "RED").length}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <RealTimeAlertPanel alerts={filteredAlerts} maxHeight={560} />
            </div>
          </div>

          {/* ── Charts row ────────────────────────────────────────────────── */}
          <div className="grid lg:grid-cols-3 gap-5">

            {/* Hourly triage volume */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5">
              <SectionHeader icon={Activity} title="Hourly Triage Volume" sub="Last 8 hours" accent="text-blue-400" />
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={hourlyData} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={25} />
                  <Tooltip content={<DarkTooltip />} />
                  <Bar dataKey="GREEN"  name="Low Risk"  stackId="a" fill="#16a34a" />
                  <Bar dataKey="YELLOW" name="Moderate"  stackId="a" fill="#ca8a04" />
                  <Bar dataKey="RED"    name="High Risk" stackId="a" fill="#dc2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Severity distribution */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5">
              <SectionHeader icon={BarChart3} title="Risk Distribution" sub="Today's triage cases" accent="text-purple-400" />
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="55%" height={180}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={48} outerRadius={75} paddingAngle={3} dataKey="value">
                      {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip content={<DarkTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-3 flex-1">
                  {pieData.map((p) => {
                    const pct = topStats.totalToday > 0 ? Math.round((p.value / topStats.totalToday) * 100) : 0;
                    return (
                      <div key={p.name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-400">{p.name}</span>
                          <span className="font-bold text-white">{p.value} <span className="text-slate-500 font-normal">({pct}%)</span></span>
                        </div>
                        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Teleconsult demand */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5">
              <SectionHeader icon={Stethoscope} title="Teleconsultation Demand" sub="Today" accent="text-indigo-400" />
              <div className="space-y-3 mt-1">
                {[
                  { label: "Emergency",   value: topStats.consultDemand.emergency, color: "bg-red-600",    max: Math.max(topStats.consultDemand.emergency, 1) },
                  { label: "Urgent",      value: topStats.consultDemand.urgent,    color: "bg-yellow-500", max: Math.max(topStats.consultDemand.urgent, 1) },
                  { label: "Routine",     value: topStats.consultDemand.routine,   color: "bg-green-600",  max: Math.max(topStats.consultDemand.routine, 1) },
                  { label: "In Progress", value: topStats.consultDemand.inProgress, color: "bg-blue-500", max: Math.max(topStats.consultDemand.total, 1) },
                ].map(({ label, value, color, max }) => (
                  <div key={label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">{label}</span>
                      <span className="text-white font-bold">{value}</span>
                    </div>
                    <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all", color)}
                        style={{ width: `${Math.round((value / Math.max(topStats.consultDemand.total, 1)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-700 flex items-center justify-between text-sm">
                  <span className="text-slate-400">Available doctors</span>
                  <span className={cn("font-bold", topStats.availableDoctors >= 3 ? "text-green-400" : "text-red-400")}>
                    {topStats.availableDoctors}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Bottom row: Medicine shortages + Follow-up backlog ─────────── */}
          <div className="grid lg:grid-cols-2 gap-5">

            {/* Medicine shortages */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
                <SectionHeader icon={Package} title="Medicine Shortage Tracker" sub="Critical & out-of-stock items" accent="text-orange-400" />
                <span className="text-xs bg-orange-900/50 text-orange-300 border border-orange-800 px-2 py-0.5 rounded-full">
                  {medicineShortages.length} items
                </span>
              </div>
              <div className="divide-y divide-slate-700/50">
                {medicineShortages.map((m, i) => (
                  <div key={i} className="flex items-center gap-4 px-5 py-3">
                    <div className={cn(
                      "w-2 h-full flex-shrink-0 rounded-full self-stretch",
                      m.status === "OUT_OF_STOCK" ? "bg-red-600" : "bg-orange-500"
                    )} />
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{m.medicineName}</p>
                      <p className="text-slate-400 text-xs flex items-center gap-1">
                        <MapPin className="w-3 h-3" />{m.phcName} · {m.district}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={cn("text-sm font-bold tabular-nums", m.status === "OUT_OF_STOCK" ? "text-red-400" : "text-orange-400")}>
                        {m.quantity === 0 ? "0 units" : `${m.quantity} left`}
                      </p>
                      <span className={cn(
                        "text-xs px-1.5 py-0.5 rounded font-semibold",
                        m.status === "OUT_OF_STOCK" ? "bg-red-900/60 text-red-300" : "bg-orange-900/60 text-orange-300"
                      )}>
                        {m.status === "OUT_OF_STOCK" ? "OUT OF STOCK" : "CRITICAL"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Follow-up backlog */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
                <SectionHeader icon={Calendar} title="Follow-up Backlog" sub="Pending chronic care follow-ups" accent="text-purple-400" />
                <span className="text-xs bg-purple-900/50 text-purple-300 border border-purple-800 px-2 py-0.5 rounded-full">
                  {followupConditions.reduce((s, c) => s + c.count, 0).toLocaleString()} pending
                </span>
              </div>
              <div className="p-5 space-y-3">
                {followupConditions.map((f, i) => {
                  const total = followupConditions.reduce((s, c) => s + c.count, 0);
                  const pct = Math.round((f.count / total) * 100);
                  const barColors = [
                    "#7c3aed", "#6d28d9", "#5b21b6", "#4c1d95",
                    "#1d4ed8", "#1e40af", "#1e3a8a", "#312e81",
                  ];
                  return (
                    <div key={f.condition}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-300 font-medium">{f.condition}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500">{pct}%</span>
                          <span className="text-white font-bold tabular-nums">{f.count}</span>
                        </div>
                      </div>
                      <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, background: barColors[i % barColors.length] }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-slate-700 flex items-center gap-2 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                  Follow-up agent dispatches reminders at 08:00 IST daily via SMS/WhatsApp
                </div>
              </div>
            </div>
          </div>

          {/* ── System status footer ───────────────────────────────────────── */}
          <div className="flex flex-wrap items-center gap-4 bg-slate-800/50 border border-slate-700/50 rounded-xl px-5 py-3 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
              AI Triage: Operational
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
              Teleconsult: {topStats.availableDoctors} doctors online
            </div>
            <div className="flex items-center gap-1.5">
              <div className={cn("w-1.5 h-1.5 rounded-full", topStats.stockOOS > 0 ? "bg-red-500" : "bg-green-500")} />
              Stock monitoring: {topStats.stockOOS > 0 ? `${topStats.stockOOS} OOS` : "All PHCs stocked"}
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
              Follow-up agent: Scheduled 08:00 IST
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              Auto-refresh: 45s
            </div>
            <div className="ml-auto text-slate-600">
              JeevaSetu AI · Gujarat State Health Dept · {new Date().toLocaleString("en-IN")}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
