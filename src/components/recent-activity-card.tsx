"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Banknote,
  ChevronDown,
  ChevronUp,
  Landmark,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { BudgetJar, Expense, Profile } from "@/types/database";
import { getCategoryTheme } from "@/lib/category-theme";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface RecentActivityCardProps {
  profile: Profile;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  deletingId: string | null;
  onDeleteExpense: (expense: Expense) => Promise<void>;
  onAddClick: () => void;
  onViewReportsClick: () => void;
  className?: string;
}

type ActivityFilter = "all" | "today" | "cash" | "bank" | "mine";

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

export function RecentActivityCard({
  profile,
  members,
  jars,
  monthExpenses,
  deletingId,
  onDeleteExpense,
  onAddClick,
  onViewReportsClick,
  className,
}: RecentActivityCardProps) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(6);

  const todayIso = getTodayIso();
  const yesterdayIso = getYesterdayIso();
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const jarMap = useMemo(() => new Map(jars.map((j) => [j.id, j])), [jars]);

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthExpenses.filter((exp) => {
      if (filter === "today" && exp.expense_date !== todayIso) return false;
      if (filter === "cash" && exp.payment_method !== "cash") return false;
      if (filter === "bank" && exp.payment_method === "cash") return false;
      if (filter === "mine" && exp.user_id !== profile.id) return false;

      if (q) {
        const jarName = exp.jar_id
          ? jarMap.get(exp.jar_id)?.name || ""
          : "";
        const authorName =
          exp.user_id === profile.id
            ? "you"
            : memberMap.get(exp.user_id)?.full_name || "";
        const haystack =
          `${exp.category} ${exp.note || ""} ${jarName} ${authorName} ${
            exp.amount
          }`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    filter,
    jarMap,
    memberMap,
    monthExpenses,
    profile.id,
    query,
    todayIso,
  ]);

  const visibleExpenses = filteredExpenses.slice(0, visibleLimit);
  const hasMore = filteredExpenses.length > visibleLimit;
  const isExpanded = visibleLimit > 6;

  // Group visible entries by date with daily subtotal
  const groupedByDay = useMemo(() => {
    const groups: Array<{
      dateIso: string;
      label: string;
      dayTotal: number;
      items: Expense[];
    }> = [];
    const byDate = new Map<string, Expense[]>();

    for (const exp of visibleExpenses) {
      const list = byDate.get(exp.expense_date) || [];
      list.push(exp);
      byDate.set(exp.expense_date, list);
    }

    for (const [dateIso, items] of byDate.entries()) {
      const label =
        dateIso === todayIso
          ? "Today"
          : dateIso === yesterdayIso
          ? "Yesterday"
          : formatShortDate(dateIso);
      const dayTotal = items.reduce(
        (sum, e) => sum + Number(e.amount || 0),
        0
      );
      groups.push({ dateIso, label, dayTotal, items });
    }

    return groups;
  }, [todayIso, visibleExpenses, yesterdayIso]);

  const filterChips: Array<{ id: ActivityFilter; label: string }> = [
    { id: "all", label: "All" },
    { id: "today", label: "Today" },
    { id: "cash", label: "Cash" },
    { id: "bank", label: "Bank" },
    { id: "mine", label: "By Me" },
  ];

  return (
    <Card className={`flex flex-col ${className ?? ""}`}>
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Recent Family Spends</CardTitle>
            <p className="text-xs font-normal text-[#000000]">
              {monthExpenses.length}{" "}
              {monthExpenses.length === 1 ? "spend" : "spends"} this month
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Search activity"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setQuery("");
              }}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFE3E8] transition-colors ${
                searchOpen
                  ? "bg-[#1e96fc]/10 text-[#1e96fc]"
                  : "bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]"
              }`}
            >
              {searchOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onAddClick}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1e96fc] px-3.5 text-xs sm:text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#1784e0]"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        {/* One-Tap Filter Pills (Segmented track on mobile, chip row on desktop) */}
        {monthExpenses.length > 0 && (
          <div className="grid w-full grid-cols-5 gap-1 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-1 sm:flex sm:w-auto sm:items-center sm:gap-1.5 sm:border-0 sm:bg-transparent sm:p-0">
            {filterChips.map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setFilter(chip.id);
                    setVisibleLimit(6);
                  }}
                  className={`flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-1 text-[11px] font-medium transition-all sm:h-8 sm:shrink-0 sm:rounded-full sm:border sm:px-3 sm:text-xs ${
                    active
                      ? "bg-[#1e96fc] text-[#FFFFFF] shadow-sm sm:border-[#1e96fc] sm:shadow-none"
                      : "bg-transparent text-[#000000] hover:bg-[#FFFFFF]/70 sm:border-[#DFE3E8] sm:bg-[#F8F9FA] sm:hover:bg-[#FFFFFF]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Expandable Search Input */}
        {searchOpen && (
          <Input
            placeholder="Search milk, groceries, family member..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-[42px] text-sm"
            autoFocus
          />
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {monthExpenses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] py-10 text-center">
            <p className="text-base font-medium text-[#000000]">
              No expenses logged this month yet
            </p>
            <p className="mt-1 text-sm font-normal text-[#000000]">
              Tap &ldquo;Add&rdquo; to log groceries, milk, or snap a bill.
            </p>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] py-8 text-center">
            <p className="text-sm font-medium text-[#000000]">
              No matching expenses found
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
              className="mt-2 text-xs font-medium text-[#1e96fc] hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div
              className={`space-y-4 ${
                isExpanded ? "max-h-[480px] overflow-y-auto pr-1" : ""
              }`}
            >
              {groupedByDay.map((group) => (
                <div key={group.dateIso} className="space-y-1.5">
                  {/* Soft Date Header with Daily Subtotal */}
                  <div className="flex items-center justify-between rounded-lg bg-[#F8F9FA] px-3 py-1.5 text-xs font-medium text-[#000000]">
                    <span>{group.label}</span>
                    <span>Day total: {formatCurrency(group.dayTotal)}</span>
                  </div>

                  <div className="divide-y divide-dashed divide-[#DFE3E8]">
                    {group.items.map((expense) => {
                      const author = memberMap.get(expense.user_id);
                      const authorName =
                        expense.user_id === profile.id
                          ? "You"
                          : author?.full_name || "Family";
                      const jar = expense.jar_id
                        ? jarMap.get(expense.jar_id)
                        : null;
                      const jarLabel = jar?.name || expense.category;
                      const isCash = expense.payment_method === "cash";
                      const theme = getCategoryTheme(jarLabel);

                      return (
                        <div
                          key={expense.id}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${theme.bgClass} ${theme.textClass}`}
                            >
                              <CategoryIcon
                                name={jar?.icon}
                                className="h-4 w-4"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#000000]">
                                {jarLabel}
                                {expense.note ? ` — ${expense.note}` : ""}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-[#000000]">
                                <span>By {authorName}</span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium">
                                  {isCash ? (
                                    <Banknote className="h-3 w-3 text-[#008000]" />
                                  ) : (
                                    <Landmark className="h-3 w-3 text-[#1e96fc]" />
                                  )}
                                  {isCash ? "Cash" : "Bank"}
                                </span>
                                {expense.is_private && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium">
                                    <Lock className="h-3 w-3" />
                                    Private
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-medium tabular-nums text-[#000000]">
                              {formatCurrency(Number(expense.amount))}
                            </span>

                            {expense.user_id === profile.id && (
                              <button
                                type="button"
                                aria-label="Delete expense"
                                disabled={deletingId === expense.id}
                                onClick={() => onDeleteExpense(expense)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#c00c0c] transition-colors hover:bg-[#c00c0c]/10 disabled:opacity-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Smart Footer Controls: Show More / Collapse + Full Reports Link */}
            {(hasMore || isExpanded || monthExpenses.length > 6) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-3">
                <div className="flex items-center gap-2">
                  {hasMore && (
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + 10)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 text-xs font-medium text-[#000000] hover:bg-[#FFFFFF]"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                      See more ({filteredExpenses.length - visibleLimit} more)
                    </button>
                  )}
                  {isExpanded && (
                    <button
                      type="button"
                      onClick={() => setVisibleLimit(6)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#000000] hover:bg-[#F8F9FA]"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                      Show less
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onViewReportsClick}
                  className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#1e96fc] hover:bg-[#1e96fc]/10"
                >
                  See Full Month
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
