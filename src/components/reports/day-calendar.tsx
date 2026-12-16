"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { shortAmount, sumOf } from "@/lib/past-months";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import type { Expense } from "@/types/database";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** From a light day to a heavy one */
const SHADES = [
  "bg-[#390099]/10 text-[#000000] dark:bg-[#b79cff]/15",
  "bg-[#390099]/30 text-[#000000] dark:bg-[#b79cff]/35",
  "bg-[#390099] text-white dark:bg-[#7442e0]",
];

interface DayCalendarProps {
  /** Like "2026-11" */
  month: string;
  spends: Expense[];
  selected: string | null;
  /** Null when the chosen day is tapped again */
  onSelect: (day: string | null) => void;
}

/** The month as a calendar. The more was spent on a day, the darker it is. */
export function DayCalendar({
  month,
  spends,
  selected,
  onSelect,
}: DayCalendarProps) {
  const [year, monthNumber] = month.split("-").map(Number);
  const emptyBefore = new Date(year, monthNumber - 1, 1).getDay();
  const dayCount = new Date(year, monthNumber, 0).getDate();
  const today = getTodayIso();

  const days = Array.from({ length: dayCount }, (_, index) => {
    const day = `${month}-${String(index + 1).padStart(2, "0")}`;
    const items = spends.filter((e) => e.expense_date === day);
    return { day, number: index + 1, total: sumOf(items), count: items.length };
  });
  // By place and not by amount, so one rent day does not make the rest pale
  const ranked = days
    .filter((d) => d.total > 0)
    .map((d) => d.total)
    .sort((a, b) => a - b);
  const shadeOf = (total: number) =>
    SHADES[
      ranked.length < 2
        ? 1
        : Math.round((ranked.indexOf(total) / (ranked.length - 1)) * 2)
    ];

  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-3">
        <CardTitle>Day by day</CardTitle>
        <p className="text-sm text-[#000000]/75">Tap a day to see its spends</p>
      </CardHeader>
      <CardContent>
        <div
          aria-hidden
          className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] text-[#000000]/75"
        >
          {WEEK.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <ul className="grid grid-cols-7 gap-1">
          {days.map(({ day, number, total, count }) => (
            <li
              key={day}
              style={
                number === 1 ? { gridColumnStart: emptyBefore + 1 } : undefined
              }
            >
              <button
                type="button"
                disabled={count === 0}
                aria-pressed={count > 0 ? selected === day : undefined}
                aria-label={`${formatShortDate(day)}, ${
                  count > 0
                    ? `${formatCurrency(total)}, ${count} ${count === 1 ? "spend" : "spends"}`
                    : "nothing spent"
                }`}
                onClick={() => onSelect(selected === day ? null : day)}
                className={`flex h-12 w-full flex-col items-center justify-center rounded-lg leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099] focus-visible:ring-offset-1 ${
                  count > 0 ? shadeOf(total) : "text-[#000000]/60"
                } ${
                  selected === day
                    ? "ring-2 ring-[#9e0059] ring-offset-2 dark:ring-[#ff5c9d] dark:ring-offset-[#1e293b]"
                    : ""
                }`}
              >
                <span
                  className={`text-[13px] ${
                    day === today
                      ? "font-medium underline underline-offset-2"
                      : ""
                  }`}
                >
                  {number}
                </span>
                {count > 0 && (
                  <span
                    data-amounts="hide"
                    className="text-[10px] tabular-nums tracking-tight"
                  >
                    {shortAmount(total).slice(1)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <p
          aria-hidden
          className="mt-3 flex items-center justify-end gap-1.5 text-xs text-[#000000]/75"
        >
          Less
          {SHADES.map((shade) => (
            <span key={shade} className={`h-3.5 w-3.5 rounded ${shade}`} />
          ))}
          More
        </p>
      </CardContent>
    </Card>
  );
}
