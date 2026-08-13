/**
 * Gujarat PHC Medicine Availability Map
 *
 * SVG-based schematic map of Gujarat districts with PHC nodes.
 * Each node is colour-coded by stock health score:
 *   🟢 Green  — score ≥ 80 (well stocked)
 *   🟡 Yellow — score 50–79 (some shortages)
 *   🟠 Orange — score 20–49 (critical shortages)
 *   🔴 Red    — score < 20 (out of stock / emergency)
 *
 * Data is passed in as a prop — no fetching inside this component.
 */
"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/helpers";
import type { PHCStockSummary } from "@/lib/stock/engine";

interface GujaratMapProps {
  phcSummaries: PHCStockSummary[];
  onSelectPHC?: (phc: PHCStockSummary) => void;
}

// ── Gujarat district approximate SVG positions ────────────────────────────────
// Coordinates are normalised to a 600×520 SVG viewport
// Districts taken from Gujarat's 33-district map geography
const DISTRICT_POSITIONS: Record<string, { x: number; y: number; label: string }> = {
  "Kutch":            { x: 80,  y: 120, label: "Kutch" },
  "Banaskantha":      { x: 175, y: 95,  label: "Banaskantha" },
  "Patan":            { x: 185, y: 145, label: "Patan" },
  "Mehsana":          { x: 225, y: 160, label: "Mehsana" },
  "Sabarkantha":      { x: 270, y: 145, label: "Sabarkantha" },
  "Aravalli":         { x: 295, y: 170, label: "Aravalli" },
  "Gandhinagar":      { x: 250, y: 190, label: "Gandhinagar" },
  "Ahmedabad":        { x: 240, y: 215, label: "Ahmedabad" },
  "Anand":            { x: 280, y: 240, label: "Anand" },
  "Kheda":            { x: 265, y: 255, label: "Kheda" },
  "Mahisagar":        { x: 295, y: 230, label: "Mahisagar" },
  "Panchmahal":       { x: 320, y: 240, label: "Panchmahal" },
  "Dahod":            { x: 350, y: 245, label: "Dahod" },
  "Vadodara":         { x: 290, y: 280, label: "Vadodara" },
  "Chhota Udaipur":   { x: 340, y: 285, label: "Chhota Udaipur" },
  "Narmada":          { x: 330, y: 315, label: "Narmada" },
  "Bharuch":          { x: 265, y: 310, label: "Bharuch" },
  "Surat":            { x: 255, y: 355, label: "Surat" },
  "Tapi":             { x: 295, y: 345, label: "Tapi" },
  "Navsari":          { x: 255, y: 390, label: "Navsari" },
  "Valsad":           { x: 255, y: 425, label: "Valsad" },
  "Dang":             { x: 300, y: 385, label: "Dang" },
  "Surendranagar":    { x: 195, y: 220, label: "Surendranagar" },
  "Rajkot":           { x: 155, y: 250, label: "Rajkot" },
  "Morbi":            { x: 155, y: 205, label: "Morbi" },
  "Jamnagar":         { x: 105, y: 240, label: "Jamnagar" },
  "Dwarka":           { x: 70,  y: 250, label: "Dwarka" },
  "Porbandar":        { x: 90,  y: 285, label: "Porbandar" },
  "Junagadh":         { x: 120, y: 310, label: "Junagadh" },
  "Gir Somnath":      { x: 120, y: 350, label: "Gir Somnath" },
  "Amreli":           { x: 160, y: 310, label: "Amreli" },
  "Bhavnagar":        { x: 195, y: 310, label: "Bhavnagar" },
  "Botad":            { x: 190, y: 275, label: "Botad" },
};

function scoreColor(score: number): string {
  if (score >= 80) return "#16a34a";   // green
  if (score >= 50) return "#ca8a04";   // yellow
  if (score >= 20) return "#ea580c";   // orange
  return "#dc2626";                     // red
}

function scoreRing(score: number): string {
  if (score >= 80) return "#bbf7d0";
  if (score >= 50) return "#fef08a";
  if (score >= 20) return "#fed7aa";
  return "#fecaca";
}

export function GujaratPHCMap({ phcSummaries, onSelectPHC }: GujaratMapProps) {
  const [hoveredPhc, setHoveredPhc] = useState<PHCStockSummary | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number } | null>(null);

  // Map PHC summaries to district positions
  // Multiple PHCs in same district are spread slightly
  const phcNodes = phcSummaries
    .map((phc, idx) => {
      const districtKey = Object.keys(DISTRICT_POSITIONS).find((d) =>
        phc.district.toLowerCase().includes(d.toLowerCase()) ||
        d.toLowerCase().includes(phc.district.toLowerCase())
      );
      const pos = districtKey
        ? DISTRICT_POSITIONS[districtKey]
        : { x: 300 + (idx % 5) * 40, y: 200 + Math.floor(idx / 5) * 40 };

      // Spread multiple PHCs within same district
      const sameDistrict = phcSummaries.filter((p) => p.district === phc.district);
      const subIdx = sameDistrict.indexOf(phc);
      const spread = sameDistrict.length > 1 ? (subIdx - (sameDistrict.length - 1) / 2) * 18 : 0;

      return {
        phc,
        x: pos.x + spread,
        y: pos.y + (subIdx > 0 ? subIdx * 15 : 0),
        color: scoreColor(phc.stockHealthScore),
        ring: scoreRing(phc.stockHealthScore),
        label: pos.label,
      };
    });

  return (
    <div className="relative bg-slate-50 border border-gray-200 rounded-2xl overflow-hidden">
      {/* Legend */}
      <div className="absolute top-3 right-3 bg-white/90 border border-gray-200 rounded-xl p-2.5 text-xs shadow-sm z-10">
        <p className="font-semibold text-gray-700 mb-1.5">Stock Health</p>
        {[
          { color: "#16a34a", label: "Good (≥80%)" },
          { color: "#ca8a04", label: "Some shortages (50–79%)" },
          { color: "#ea580c", label: "Critical (20–49%)" },
          { color: "#dc2626", label: "Emergency (<20%)" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5 mb-1">
            <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
            <span className="text-gray-600">{label}</span>
          </div>
        ))}
      </div>

      <svg
        viewBox="0 0 600 520"
        className="w-full h-auto"
        style={{ minHeight: 360 }}
      >
        {/* Background — schematic Gujarat outline */}
        <rect width="600" height="520" fill="#f8fafc" />

        {/* Grid lines */}
        {[100, 200, 300, 400, 500].map((x) => (
          <line key={`vg${x}`} x1={x} y1="0" x2={x} y2="520" stroke="#e2e8f0" strokeWidth="0.5" />
        ))}
        {[100, 200, 300, 400].map((y) => (
          <line key={`hg${y}`} x1="0" y1={y} x2="600" y2={y} stroke="#e2e8f0" strokeWidth="0.5" />
        ))}

        {/* Gujarat coast schematic */}
        <path
          d="M 60 100 L 50 160 L 60 200 L 50 240 L 70 270 L 80 320 L 90 360 L 100 390 L 115 420 L 130 440 L 160 455 L 200 460 L 240 465 L 260 480 L 265 465 L 280 450 L 310 440 L 340 430 L 360 420 L 370 400 L 360 380 L 340 370 L 310 360 L 290 340 L 280 320 L 270 290 L 260 260 L 250 230 L 270 210 L 280 190 L 285 160 L 310 140 L 330 130 L 340 120 L 330 100 L 300 90 L 260 80 L 200 75 L 150 80 L 100 90 Z"
          fill="#e0f2fe"
          stroke="#93c5fd"
          strokeWidth="1"
          opacity="0.5"
        />

        {/* PHC nodes */}
        {phcNodes.map(({ phc, x, y, color, ring }) => (
          <g
            key={phc.phcId}
            style={{ cursor: "pointer" }}
            onMouseEnter={(e) => {
              setHoveredPhc(phc);
              const svg = (e.currentTarget as SVGGElement).closest("svg");
              const rect = svg?.getBoundingClientRect();
              if (rect) {
                const svgX = (x / 600) * rect.width;
                const svgY = (y / 520) * rect.height;
                setTooltip({ x: svgX, y: svgY });
              }
            }}
            onMouseLeave={() => { setHoveredPhc(null); setTooltip(null); }}
            onClick={() => onSelectPHC?.(phc)}
          >
            {/* Pulse ring for critical PHCs */}
            {phc.stockHealthScore < 50 && (
              <circle cx={x} cy={y} r="12" fill={ring} opacity="0.5" />
            )}
            {/* Main node */}
            <circle cx={x} cy={y} r="7" fill={color} stroke="white" strokeWidth="1.5" />
            {/* PHC name label */}
            <text
              x={x}
              y={y + 17}
              textAnchor="middle"
              fontSize="7"
              fill="#475569"
              fontWeight="500"
            >
              {phc.phcName.replace(/^PHC\s*/i, "").slice(0, 10)}
            </text>
            {/* Score badge */}
            <text
              x={x}
              y={y + 3}
              textAnchor="middle"
              fontSize="6"
              fill="white"
              fontWeight="bold"
            >
              {phc.stockHealthScore}
            </text>
          </g>
        ))}

        {/* District labels (background) */}
        {Object.entries(DISTRICT_POSITIONS)
          .filter(([d]) => !phcNodes.some((n) => n.label === d))
          .map(([, pos]) => (
            <text
              key={pos.label}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              fontSize="6.5"
              fill="#cbd5e1"
            >
              {pos.label}
            </text>
          ))}
      </svg>

      {/* Tooltip */}
      {hoveredPhc && tooltip && (
        <div
          className="absolute z-20 pointer-events-none bg-white border border-gray-200 rounded-xl shadow-xl p-3 text-xs max-w-[200px]"
          style={{
            left: Math.min(tooltip.x + 12, 380),
            top: Math.max(tooltip.y - 60, 8),
          }}
        >
          <p className="font-bold text-gray-900">{hoveredPhc.phcName}</p>
          <p className="text-gray-500">{hoveredPhc.district}</p>
          <div className="mt-1.5 space-y-0.5">
            <p>
              <span
                className="inline-block w-2 h-2 rounded-full mr-1"
                style={{ background: scoreColor(hoveredPhc.stockHealthScore) }}
              />
              Health score: <strong>{hoveredPhc.stockHealthScore}/100</strong>
            </p>
            <p className="text-green-600">✓ Adequate: {hoveredPhc.adequateItems}</p>
            {hoveredPhc.lowItems > 0 && <p className="text-yellow-600">⚠ Low: {hoveredPhc.lowItems}</p>}
            {hoveredPhc.criticalItems > 0 && <p className="text-orange-600">⚠ Critical: {hoveredPhc.criticalItems}</p>}
            {hoveredPhc.outOfStockItems > 0 && <p className="text-red-600">✗ Out of stock: {hoveredPhc.outOfStockItems}</p>}
            {hoveredPhc.expiringItems > 0 && <p className="text-purple-600">⏰ Expiring: {hoveredPhc.expiringItems}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
