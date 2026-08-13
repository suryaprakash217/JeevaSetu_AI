/**
 * Gujarat Healthcare Command Map
 *
 * SVG-based operational map of Gujarat's 33 districts.
 * Each district node renders with a layered overlay:
 *   - Risk level (triage severity distribution)
 *   - Medicine availability
 *   - Teleconsultation demand
 *   - PHC count
 *
 * Supports filter modes: risk | stock | consult
 */
"use client";

import { useState, useCallback, type ElementType, type MouseEvent } from "react";
import { cn } from "@/lib/utils/helpers";
import { AlertTriangle, Package, Stethoscope, Activity } from "lucide-react";

export type MapFilterMode = "risk" | "stock" | "consult";

export interface DistrictData {
  district: string;
  phcCount: number;
  // risk
  cases: number;
  red: number;
  yellow: number;
  green: number;
  // stock
  stockScore: number;       // 0–100
  stockAlerts: number;
  // consult
  consultDemand: number;
  activeConsults: number;
}

interface TooltipState {
  x: number;
  y: number;
  district: DistrictData;
}

// ── District SVG positions (600×520 viewport) ─────────────────────────────────
// Full 33-district Gujarat layout
const DISTRICTS: Record<string, { x: number; y: number }> = {
  "Kutch":            { x: 80,  y: 120 },
  "Banaskantha":      { x: 185, y: 90  },
  "Patan":            { x: 195, y: 140 },
  "Mehsana":          { x: 230, y: 158 },
  "Sabarkantha":      { x: 272, y: 143 },
  "Aravalli":         { x: 298, y: 168 },
  "Gandhinagar":      { x: 252, y: 188 },
  "Ahmedabad":        { x: 238, y: 213 },
  "Anand":            { x: 278, y: 240 },
  "Kheda":            { x: 262, y: 255 },
  "Mahisagar":        { x: 298, y: 228 },
  "Panchmahal":       { x: 320, y: 240 },
  "Dahod":            { x: 348, y: 246 },
  "Vadodara":         { x: 290, y: 278 },
  "Chhota Udaipur":   { x: 338, y: 283 },
  "Narmada":          { x: 328, y: 315 },
  "Bharuch":          { x: 265, y: 308 },
  "Surat":            { x: 258, y: 350 },
  "Tapi":             { x: 295, y: 343 },
  "Navsari":          { x: 258, y: 385 },
  "Valsad":           { x: 258, y: 420 },
  "Dang":             { x: 302, y: 383 },
  "Surendranagar":    { x: 195, y: 218 },
  "Rajkot":           { x: 152, y: 248 },
  "Morbi":            { x: 153, y: 203 },
  "Jamnagar":         { x: 105, y: 238 },
  "Devbhumi Dwarka":  { x: 68,  y: 248 },
  "Porbandar":        { x: 88,  y: 285 },
  "Junagadh":         { x: 120, y: 308 },
  "Gir Somnath":      { x: 122, y: 348 },
  "Amreli":           { x: 162, y: 308 },
  "Bhavnagar":        { x: 195, y: 308 },
  "Botad":            { x: 190, y: 273 },
};

// Gulf of Khambhat coastline indicator
const GUJARAT_COAST = "M60,100 L48,162 L58,200 L48,242 L68,272 L78,322 L88,362 L98,392 L114,422 L130,442 L160,456 L198,461 L238,466 L258,480 L265,466 L280,452 L310,442 L340,432 L362,420 L372,400 L362,380 L342,368 L312,360 L290,342 L280,320 L272,290 L262,258 L248,228 L268,210 L282,188 L286,158 L310,140 L332,130 L342,120 L332,100 L302,88 L260,78 L198,73 L148,78 L98,90 Z";

// Aravallis / eastern boundary hint
const EASTERN_HILLS = "M298,168 L318,155 L338,148 L358,158 L370,175 L360,190 L348,205 L342,220 L338,240 L340,258 L345,278 L340,300 L330,318";

function riskColor(d: DistrictData): string {
  if (!d.cases) return "#334155";
  const ratio = d.red / Math.max(d.cases, 1);
  if (ratio > 0.3) return "#dc2626";
  if (ratio > 0.15) return "#f97316";
  if (d.yellow / Math.max(d.cases, 1) > 0.4) return "#ca8a04";
  return "#16a34a";
}

function stockColor(score: number): string {
  if (score >= 80) return "#16a34a";
  if (score >= 55) return "#ca8a04";
  if (score >= 30) return "#f97316";
  return "#dc2626";
}

function consultColor(demand: number): string {
  if (demand === 0) return "#334155";
  if (demand >= 8) return "#7c3aed";
  if (demand >= 4) return "#6d28d9";
  if (demand >= 2) return "#4f46e5";
  return "#3b82f6";
}

function nodeColor(d: DistrictData, mode: MapFilterMode): string {
  if (mode === "risk") return riskColor(d);
  if (mode === "stock") return stockColor(d.stockScore);
  return consultColor(d.consultDemand);
}

function nodeRadius(d: DistrictData, mode: MapFilterMode): number {
  const base = 9;
  if (mode === "risk") return base + Math.min(d.cases * 0.5, 6);
  if (mode === "consult") return base + Math.min(d.consultDemand * 1.2, 8);
  return base + (d.stockAlerts > 0 ? 3 : 0);
}

interface GujaratCommandMapProps {
  districts: DistrictData[];
  filterMode: MapFilterMode;
  selectedDistrict: string | null;
  onSelectDistrict: (district: string | null) => void;
}

export function GujaratCommandMap({
  districts,
  filterMode,
  selectedDistrict,
  onSelectDistrict,
}: GujaratCommandMapProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const districtMap = new Map(districts.map((d) => [d.district, d]));

  const handleMouseEnter = useCallback(
    (e: MouseEvent<SVGGElement>, district: DistrictData) => {
      const svg = (e.currentTarget as SVGGElement).closest("svg");
      const rect = svg?.getBoundingClientRect();
      const pos = DISTRICTS[district.district];
      if (rect && pos) {
        const sx = (pos.x / 600) * rect.width;
        const sy = (pos.y / 520) * rect.height;
        setTooltip({ x: sx, y: sy, district });
      }
    },
    []
  );

  return (
    <div className="relative w-full" style={{ background: "#0f172a" }}>
      <svg viewBox="0 0 600 520" className="w-full h-auto" style={{ minHeight: 340 }}>
        {/* Deep background */}
        <rect width="600" height="520" fill="#0f172a" />

        {/* Fine grid */}
        {Array.from({ length: 6 }, (_, i) => (i + 1) * 85).map((x) => (
          <line key={`vg${x}`} x1={x} y1="0" x2={x} y2="520" stroke="#1e293b" strokeWidth="0.6" />
        ))}
        {Array.from({ length: 5 }, (_, i) => (i + 1) * 90).map((y) => (
          <line key={`hg${y}`} x1="0" y1={y} x2="600" y2={y} stroke="#1e293b" strokeWidth="0.6" />
        ))}

        {/* Gujarat coast fill */}
        <path d={GUJARAT_COAST} fill="#0c1929" stroke="#1e3a5f" strokeWidth="1.2" opacity="0.9" />

        {/* Eastern hills hint */}
        <path d={EASTERN_HILLS} fill="none" stroke="#1e3a5f" strokeWidth="0.8" strokeDasharray="4,3" opacity="0.5" />

        {/* Sea label */}
        <text x="32" y="320" fontSize="7" fill="#1e40af" opacity="0.5" transform="rotate(-15,32,320)">Arabian Sea</text>
        <text x="175" y="490" fontSize="7" fill="#1e40af" opacity="0.5">Gulf of Khambhat</text>

        {/* District nodes */}
        {Object.entries(DISTRICTS).map(([name, pos]) => {
          const d = districtMap.get(name);
          if (!d) {
            // Empty district — ghost node
            return (
              <g key={name}>
                <circle cx={pos.x} cy={pos.y} r="7" fill="#1e293b" stroke="#334155" strokeWidth="1" opacity="0.6" />
                <text x={pos.x} y={pos.y + 16} textAnchor="middle" fontSize="6" fill="#475569" opacity="0.7">{name.split(" ")[0]}</text>
              </g>
            );
          }

          const color = nodeColor(d, filterMode);
          const r = nodeRadius(d, filterMode);
          const isSelected = selectedDistrict === name;
          const hasAlert = d.red > 0 || d.stockAlerts > 0;

          return (
            <g
              key={name}
              style={{ cursor: "pointer" }}
              onMouseEnter={(e) => handleMouseEnter(e, d)}
              onMouseLeave={() => setTooltip(null)}
              onClick={() => onSelectDistrict(isSelected ? null : name)}
            >
              {/* Outer pulse ring for alert districts */}
              {hasAlert && (
                <circle
                  cx={pos.x} cy={pos.y} r={r + 6}
                  fill="none"
                  stroke={color}
                  strokeWidth="1"
                  opacity="0.25"
                />
              )}
              {/* Selection ring */}
              {isSelected && (
                <circle
                  cx={pos.x} cy={pos.y} r={r + 4}
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="1.5"
                  opacity="0.9"
                />
              )}
              {/* Main node */}
              <circle
                cx={pos.x} cy={pos.y} r={r}
                fill={color}
                stroke="#0f172a"
                strokeWidth="1.5"
                opacity={isSelected ? 1 : 0.88}
              />
              {/* Inner count */}
              {d.cases > 0 && (
                <text x={pos.x} y={pos.y + 3.5} textAnchor="middle" fontSize="6.5" fill="white" fontWeight="bold">
                  {d.cases > 99 ? "99+" : d.cases}
                </text>
              )}
              {/* Label */}
              <text
                x={pos.x} y={pos.y + r + 9}
                textAnchor="middle"
                fontSize="6"
                fill={isSelected ? "#f8fafc" : "#94a3b8"}
                fontWeight={isSelected ? "700" : "400"}
              >
                {name.split(" ")[0]}
              </text>
              {/* Stock alert badge */}
              {filterMode === "stock" && d.stockAlerts > 0 && (
                <text x={pos.x + r - 2} y={pos.y - r + 3} textAnchor="middle" fontSize="7" fill="#fbbf24" fontWeight="bold">!</text>
              )}
            </g>
          );
        })}

        {/* Connection lines between high-demand clusters */}
        {filterMode === "consult" && districts
          .filter((d) => d.consultDemand >= 3)
          .slice(0, 5)
          .map((d) => {
            const pos = DISTRICTS[d.district];
            if (!pos) return null;
            return (
              <circle
                key={`ring-${d.district}`}
                cx={pos.x} cy={pos.y}
                r={nodeRadius(d, "consult") + 12}
                fill="none"
                stroke="#6d28d9"
                strokeWidth="0.6"
                strokeDasharray="3,4"
                opacity="0.35"
              />
            );
          })
        }

        {/* North arrow */}
        <g transform="translate(565,30)">
          <circle cx="0" cy="0" r="12" fill="#1e293b" stroke="#334155" strokeWidth="1" />
          <text x="0" y="4" textAnchor="middle" fontSize="9" fill="#94a3b8" fontWeight="bold">N</text>
          <line x1="0" y1="-8" x2="0" y2="-4" stroke="#60a5fa" strokeWidth="1.5" />
        </g>

        {/* Scale hint */}
        <line x1="28" y1="498" x2="88" y2="498" stroke="#334155" strokeWidth="1.5" />
        <text x="58" y="512" textAnchor="middle" fontSize="6.5" fill="#475569">~100 km</text>
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="absolute z-30 pointer-events-none border rounded-xl shadow-2xl p-3 text-xs"
          style={{
            left: Math.min(tooltip.x + 14, 340),
            top: Math.max(tooltip.y - 75, 8),
            background: "#1e293b",
            borderColor: "#334155",
            minWidth: 175,
          }}
        >
          <p className="font-bold text-white text-sm mb-1.5">{tooltip.district.district}</p>
          <div className="space-y-1 text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Cases today</span>
              <span className="font-medium">{tooltip.district.cases}</span>
            </div>
            {tooltip.district.red > 0 && (
              <div className="flex justify-between text-red-400">
                <span>High-risk</span>
                <span className="font-bold">{tooltip.district.red}</span>
              </div>
            )}
            {tooltip.district.yellow > 0 && (
              <div className="flex justify-between text-yellow-400">
                <span>Moderate</span>
                <span>{tooltip.district.yellow}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">PHC stock</span>
              <span style={{ color: stockColor(tooltip.district.stockScore) }}>{tooltip.district.stockScore}/100</span>
            </div>
            {tooltip.district.consultDemand > 0 && (
              <div className="flex justify-between text-indigo-300">
                <span>Consult demand</span>
                <span>{tooltip.district.consultDemand}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-400">
              <span>PHCs registered</span>
              <span>{tooltip.district.phcCount}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Filter mode toggle ─────────────────────────────────────────────────────────

const FILTER_OPTIONS: { mode: MapFilterMode; label: string; icon: ElementType; color: string }[] = [
  { mode: "risk",    label: "Risk Level",   icon: AlertTriangle,  color: "text-red-400" },
  { mode: "stock",   label: "Medicine",     icon: Package,        color: "text-yellow-400" },
  { mode: "consult", label: "Teleconsult",  icon: Stethoscope,    color: "text-indigo-400" },
];

interface MapLegendProps {
  filterMode: MapFilterMode;
  onFilterChange: (mode: MapFilterMode) => void;
}

export function MapFilterBar({ filterMode, onFilterChange }: MapLegendProps) {
  return (
    <div className="flex items-center gap-2">
      {FILTER_OPTIONS.map(({ mode, label, icon: Icon, color }) => (
        <button
          key={mode}
          onClick={() => onFilterChange(mode)}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border",
            filterMode === mode
              ? "bg-slate-600 border-slate-400 text-white"
              : "bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-500"
          )}
        >
          <Icon className={cn("w-3.5 h-3.5", filterMode === mode ? color : "")} />
          {label}
        </button>
      ))}
    </div>
  );
}

// ── Map legend strip ───────────────────────────────────────────────────────────

export function MapLegend({ mode }: { mode: MapFilterMode }) {
  const items =
    mode === "risk"
      ? [
          { color: "#dc2626", label: ">30% high-risk" },
          { color: "#f97316", label: "15–30% high-risk" },
          { color: "#ca8a04", label: "Moderate cases" },
          { color: "#16a34a", label: "Low risk" },
          { color: "#334155", label: "No data today" },
        ]
      : mode === "stock"
      ? [
          { color: "#16a34a", label: "Good (≥80)" },
          { color: "#ca8a04", label: "Some shortages" },
          { color: "#f97316", label: "Critical" },
          { color: "#dc2626", label: "Emergency" },
        ]
      : [
          { color: "#7c3aed", label: "High demand (8+)" },
          { color: "#4f46e5", label: "Medium (4–7)" },
          { color: "#3b82f6", label: "Low (1–3)" },
          { color: "#334155", label: "None" },
        ];

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {items.map(({ color, label }) => (
        <div key={label} className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
          <span className="text-xs text-slate-400">{label}</span>
        </div>
      ))}
    </div>
  );
}
