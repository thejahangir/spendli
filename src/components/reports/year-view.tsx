"use client";

import { FileSpreadsheet } from "lucide-react";
import { BudgetCard } from "@/components/reports/breakdown";
import { MonthBars } from "@/components/reports/month-bars";
import { Card, CardContent } from "@/components/ui/card";
import {
  getBudgetLines,
  getYear,
  monthName,
  type MonthLimits,
} from "@/lib/past-months";
import { saveSheet } from "@/lib/share-picture";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar, Expense, Profile } from "@/types/database";

const NO_LIMITS: MonthLimits = {
  family: 0,
  byJar: new Map(),
  remembered: true,
};

interface YearViewProps {
  year: string;
  months: string[];
  current: string;
  /** Shared spends only */
  spendsOf: (month: string) => Expense[];
  jars: BudgetJar[];
  members: Profile[];
  onOpenMonth: (month: string) => void;
}

export function YearView({
  year,
  months,
  current,
  spendsOf,
  jars,
  members,
  onOpenMonth,
}: YearViewProps) {
  const summary = getYear(months, spendsOf, current);
  const spends = months.flatMap(spendsOf);
  const running = months.includes(current);
  const facts: Array<[string, string]> = [];
  if (summary.average !== null && months.length > 1) {
    facts.push(["Average for each month", formatCurrency(summary.average)]);
  }
  if (summary.highest && summary.lowest) {
    facts.push(
      ["Highest month", monthName(summary.highest)],
      ["Lowest month", monthName(summary.lowest)]
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardContent className="space-y-4 pt-5 sm:pt-6">
          <p className="text-lg font-medium leading-snug text-[#000000]">
            {running
              ? `Your family has spent ${formatCurrency(summary.total)} in ${year} so far.`
              : `Your family spent ${formatCurrency(summary.total)} in ${year}.`}
          </p>
          <MonthBars
            months={summary.months}
            current={current}
            onSelect={onOpenMonth}
          />
          <p className="text-xs text-[#000000]/75">Tap a month to open it.</p>
          {facts.length > 0 && (
            <dl className="divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
              {facts.map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 py-2.5 text-sm"
                >
                  <dt className="text-[#000000]/75">{label}</dt>
                  <dd className="font-medium tabular-nums text-[#000000]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {spends.length > 0 && (
            <button
              type="button"
              onClick={() =>
                saveSheet(`Spendli ${year}`, spends, jars, members)
              }
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-[#390099]"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download the year for Excel
            </button>
          )}
        </CardContent>
      </Card>
      {spends.length > 0 && (
        <div className="lg:col-span-5">
          <BudgetCard
            title={`Where it went in ${year}`}
            lines={getBudgetLines(spends, jars, NO_LIMITS).lines}
          />
        </div>
      )}
    </div>
  );
}
