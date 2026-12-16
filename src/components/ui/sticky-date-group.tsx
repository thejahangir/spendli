"use client";

import type { ReactNode } from "react";
import { formatCurrency } from "@/lib/utils";

interface StickyDateGroupProps {
  label: string;
  totalAmount?: number;
  countLabel?: string;
  /** Where the label sticks, e.g. below the app header when the page itself scrolls */
  stickyTopClass?: string;
  children: ReactNode;
}

export function StickyDateGroup({
  label,
  totalAmount,
  countLabel,
  stickyTopClass = "top-0",
  children,
}: StickyDateGroupProps) {
  return (
    <div className="space-y-1.5">
      <div className={`under-top-bar sticky ${stickyTopClass} z-10 flex min-h-[36px] items-center justify-between rounded-xl border border-[#DFE3E8]/70 bg-[#F8F9FA]/95 px-3 py-1.5 text-xs font-medium text-[#000000] backdrop-blur-sm`}>
        <span>{label}</span>
        {typeof totalAmount === "number" ? (
          <span className="tabular-nums">
            Day total: {formatCurrency(totalAmount)}
          </span>
        ) : countLabel ? (
          <span className="tabular-nums text-[#000000]/75">{countLabel}</span>
        ) : null}
      </div>
      <div>{children}</div>
    </div>
  );
}
