"use client";

import { cn } from "@/lib/utils/helpers";

interface DisclaimerBannerProps {
  text: string;
  className?: string;
}

export function DisclaimerBanner({ text, className }: DisclaimerBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-800 rounded-lg px-4 py-3 text-sm",
        className
      )}
    >
      <span className="text-base leading-none mt-0.5">⚠️</span>
      <p className="leading-relaxed">{text}</p>
    </div>
  );
}
