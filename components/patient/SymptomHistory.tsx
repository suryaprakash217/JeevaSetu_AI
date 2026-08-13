"use client";

import { cn } from "@/lib/utils/helpers";
import { formatDate } from "@/lib/utils/helpers";
import type { SeverityLevel } from "@/lib/risk/severity-levels";
import { SEVERITY_LABELS } from "@/lib/risk/severity-levels";
import { Clock, ChevronRight } from "lucide-react";

interface HistoryItem {
  id: string;
  severity: SeverityLevel;
  symptomsRaw: string;
  createdAt: string;
  escalationRequired: boolean;
}

interface SymptomHistoryProps {
  items: HistoryItem[];
  onSelect?: (id: string) => void;
  locale?: "en" | "gu" | "hi";
}

const SEVERITY_BADGE: Record<SeverityLevel, string> = {
  GREEN: "bg-green-100 text-green-800",
  YELLOW: "bg-yellow-100 text-yellow-800",
  RED: "bg-red-100 text-red-800",
};

export function SymptomHistory({ items, onSelect, locale = "gu" }: SymptomHistoryProps) {
  if (items.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500">
        <Clock className="w-10 h-10 mx-auto mb-2 opacity-40" />
        <p>No previous checks found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onSelect?.(item.id)}
          className="w-full flex items-center gap-4 bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-blue-300 hover:shadow-sm transition-all text-left tap-target"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", SEVERITY_BADGE[item.severity])}>
                {SEVERITY_LABELS[item.severity][locale as keyof typeof SEVERITY_LABELS.GREEN] ?? SEVERITY_LABELS[item.severity].en}
              </span>
              {item.escalationRequired && (
                <span className="text-xs text-red-600 font-medium">Escalated</span>
              )}
            </div>
            <p className="text-sm text-gray-700 truncate">{item.symptomsRaw}</p>
            <p className="text-xs text-gray-400 mt-1">{formatDate(item.createdAt)}</p>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
        </button>
      ))}
    </div>
  );
}
