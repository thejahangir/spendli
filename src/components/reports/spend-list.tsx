"use client";

import { useMemo, useState } from "react";
import { Lock, Search, X } from "lucide-react";
import { Pill } from "@/components/budgets/parts";
import { CategoryIcon } from "@/components/category-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StickyDateGroup } from "@/components/ui/sticky-date-group";
import { getCategoryTheme } from "@/lib/category-theme";
import { LEFT_FAMILY, sumOf } from "@/lib/past-months";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { BudgetJar, Expense, Profile } from "@/types/database";
import { SmoothList } from "@/components/ui/collapse";

const FIRST_FEW = 10;

interface SpendListProps {
  title: string;
  /** Newest first */
  spends: Expense[];
  /** e.g. "Groceries", when only some spends are shown */
  filterLabel: string | null;
  onClearFilter: () => void;
  onOpen: (spend: Expense) => void;
  members: Profile[];
  jars: BudgetJar[];
  myId: string;
}

/** Give it a new key to start again without a search. */
export function SpendList({
  title,
  spends,
  filterLabel,
  onClearFilter,
  onOpen,
  members,
  jars,
  myId,
}: SpendListProps) {
  const [query, setQuery] = useState("");
  const [biggestFirst, setBiggestFirst] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const names = useMemo(
    () => new Map(members.map((m) => [m.id, m.full_name || "Family Member"])),
    [members]
  );
  const jarMap = useMemo(() => new Map(jars.map((j) => [j.id, j])), [jars]);
  const nameOf = (e: Expense) =>
    e.user_id === myId ? "You" : names.get(e.user_id) ?? LEFT_FAMILY;

  const words = query.trim().toLowerCase().replace(/[₹,]/g, "");
  const found = spends.filter((e) =>
    [
      e.note,
      e.category,
      jarMap.get(e.jar_id ?? "")?.name,
      nameOf(e),
      names.get(e.user_id),
      Number(e.amount),
    ]
      .join(" ")
      .toLowerCase()
      .includes(words)
  );
  const sorted = biggestFirst
    ? [...found].sort((a, b) => Number(b.amount) - Number(a.amount))
    : found;

  const byDay = (shown: Expense[]) => {
    const days: Array<{ day: string; items: Expense[] }> = [];
    for (const e of shown) {
      const last = days[days.length - 1];
      if (last?.day === e.expense_date) last.items.push(e);
      else days.push({ day: e.expense_date, items: [e] });
    }
    return days;
  };

  const row = (e: Expense) => {
    const jar = jarMap.get(e.jar_id ?? "");
    const group = jar?.name || e.category;
    const what = e.note || e.category;
    const theme = getCategoryTheme(group);
    return (
      <li key={e.id}>
        <button
          type="button"
          onClick={() => onOpen(e)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-xl py-2 text-left transition-colors hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
        >
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${theme.bgClass} ${theme.textClass}`}
          >
            <CategoryIcon name={jar?.icon} className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-[#000000]">
              {what}
            </span>
            <span className="flex items-center gap-1 text-xs text-[#000000]/75">
              {e.is_private && (
                <Lock className="h-3 w-3 shrink-0" aria-label="Private" />
              )}
              <span className="truncate">
                {[
                  group === what ? null : group,
                  nameOf(e),
                  e.payment_method === "cash" ? "Cash" : "Bank",
                  biggestFirst ? formatShortDate(e.expense_date) : null,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </span>
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
            {formatCurrency(Number(e.amount))}
          </span>
        </button>
      </li>
    );
  };
  const listClass =
    "divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10";

  return (
    <Card>
      <CardHeader className="gap-2 space-y-0 pb-3 sm:pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <CardTitle>{title}</CardTitle>
          <p className="text-sm tabular-nums text-[#000000]">
            {found.length} {found.length === 1 ? "spend" : "spends"},{" "}
            <span className="font-medium">{formatCurrency(sumOf(found))}</span>
          </p>
        </div>
        {filterLabel && (
          <div className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#9e0059]/30 bg-[#9e0059]/10 pl-3 text-sm text-[#000000]">
            <span className="min-w-0 truncate">
              Showing only <span className="font-medium">{filterLabel}</span>
            </span>
            <button
              type="button"
              onClick={onClearFilter}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-3 text-xs font-medium text-[#9e0059]"
            >
              <X className="h-4 w-4" />
              Show all
            </button>
          </div>
        )}
        {spends.length > 5 && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#000000]/55" />
              <Input
                id="spend-search"
                aria-label="Search these spends"
                placeholder="Search name or amount"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-10 pr-11"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-[#000000]/70"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <Pill active={!biggestFirst} onClick={() => setBiggestFirst(false)}>
                By day
              </Pill>
              <Pill active={biggestFirst} onClick={() => setBiggestFirst(true)}>
                Biggest first
              </Pill>
            </div>
          </>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!found.length && (
          <p className="py-6 text-center text-sm text-[#000000]">
            {words ? "Nothing found. Try another word." : "No spends here."}
          </p>
        )}
        {found.length > 0 && (
          <SmoothList all={showAll} className="space-y-3">
            {(all) => {
              const shown = all ? sorted : sorted.slice(0, FIRST_FEW);
              if (biggestFirst) {
                return <ul className={listClass}>{shown.map(row)}</ul>;
              }
              return byDay(shown).map(({ day, items }) => (
                <StickyDateGroup
                  key={day}
                  label={formatShortDate(day)}
                  // The whole day, even when "See all" hides a part of it
                  totalAmount={sumOf(
                    found.filter((e) => e.expense_date === day)
                  )}
                  stickyTopClass="top-[66px] md:top-[84px]"
                >
                  <ul className={listClass}>{items.map(row)}</ul>
                </StickyDateGroup>
              ));
            }}
          </SmoothList>
        )}
        {sorted.length > FIRST_FEW && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-sm font-medium text-[#390099] hover:bg-[#F8F9FA]"
          >
            {showAll ? "Show less" : `See all ${sorted.length}`}
          </button>
        )}
      </CardContent>
    </Card>
  );
}
