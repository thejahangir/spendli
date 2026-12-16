"use client";

import { monthName, rangeOf, shortAmount } from "@/lib/past-months";
import { formatCurrency } from "@/lib/utils";

interface MonthBarsProps {
  months: Array<{ month: string; total: number }>;
  /** Leave out when no month is open, as in the year view */
  selected?: string;
  current: string;
  onSelect: (month: string) => void;
}

/** Each bar is a button that opens its month. */
export function MonthBars({
  months,
  selected,
  current,
  onSelect,
}: MonthBarsProps) {
  const max = Math.max(...months.map((m) => m.total), 1);
  const many = months.length > 6;
  return (
    <ul
      aria-label="Spend of each month"
      className={`flex items-end ${many ? "gap-0.5 sm:gap-2" : "gap-2"}`}
    >
      {months.map(({ month, total }) => {
        const active = month === selected;
        const soFar = month === current;
        return (
          <li key={month} className="min-w-0 max-w-[96px] flex-1">
            <button
              type="button"
              aria-pressed={selected ? active : undefined}
              aria-label={`${rangeOf(month).label}${
                soFar ? " so far" : ""
              }, ${formatCurrency(total)}`}
              title={`${rangeOf(month).label}: ${formatCurrency(total)}`}
              onClick={() => onSelect(month)}
              className="group flex w-full flex-col items-center rounded-xl pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
            >
              <span className="flex h-28 w-full flex-col items-center justify-end border-b border-[#D1D5DB]">
                <span
                  data-amounts="hide"
                  className={`mb-1 whitespace-nowrap tabular-nums ${
                    many
                      ? "text-[9px] tracking-tighter sm:text-[11px] sm:tracking-normal"
                      : "text-[11px]"
                  } ${
                    active
                      ? "font-medium text-[#000000]"
                      : "text-[#000000]/70"
                  }`}
                >
                  {/* Twelve bars on a phone leave no room for the ₹ */}
                  {many ? shortAmount(total).slice(1) : shortAmount(total)}
                </span>
                <span
                  style={{
                    height: total > 0 ? Math.max((total / max) * 80, 3) : 0,
                  }}
                  className={`w-full max-w-[40px] rounded-t transition-colors ${
                    active || !selected
                      ? "bg-[#390099] dark:bg-[#b79cff]"
                      : "bg-[#390099]/25 group-hover:bg-[#390099]/45 dark:bg-[#b79cff]/30 dark:group-hover:bg-[#b79cff]/50"
                  }`}
                />
              </span>
              <span
                className={`flex min-h-[32px] flex-col items-center pt-1 text-[11px] leading-tight ${
                  active ? "font-medium text-[#390099]" : "text-[#000000]/75"
                }`}
              >
                {monthName(month, "short").slice(0, 3)}
                {soFar && !many && (
                  <span className="text-[10px] font-normal">so far</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
