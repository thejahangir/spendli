"use client";

import { buttonVariants } from "@/components/ui/button";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Banknote,
  ChevronDown,
  Landmark,
  Lock,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { BudgetJar, Expense, Profile } from "@/types/database";
import { getCategoryTheme } from "@/lib/category-theme";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { StickyDateGroup } from "@/components/ui/sticky-date-group";
import { ReplyMarks, SpendReplies } from "@/components/replies/spend-replies";
import { Collapse, SmoothList } from "@/components/ui/collapse";

interface RecentActivityCardProps {
  profile: Profile;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  onDeleteExpense: (expense: Expense) => void;
  onAddClick: () => void;
  onViewReportsClick: () => void;
  className?: string;
}

const COLLAPSED_LIMIT = 5;

type ActivityFilter =
  | "all"
  | "week"
  | "today"
  | "mine"
  | "shared"
  | "cash"
  | "bank";

function addDaysToIso(baseIso: string, delta: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + delta);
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
  onDeleteExpense,
  onAddClick,
  onViewReportsClick,
  className,
}: RecentActivityCardProps) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [memberFilterId, setMemberFilterId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [openExpenseId, setOpenExpenseId] = useState<string | null>(null);
  const [showAllFilters, setShowAllFilters] = useState(false);

  const todayIso = getTodayIso();
  const yesterdayIso = useMemo(() => addDaysToIso(todayIso, -1), [todayIso]);
  const weekStartIso = useMemo(() => {
    const d = new Date(`${todayIso}T00:00:00`);
    const day = d.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    return addDaysToIso(todayIso, diffToMon);
  }, [todayIso]);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const jarMap = useMemo(() => new Map(jars.map((j) => [j.id, j])), [jars]);

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthExpenses.filter((exp) => {
      if (filter === "today" && exp.expense_date !== todayIso) return false;
      if (filter === "week" && exp.expense_date < weekStartIso) return false;
      if (filter === "cash" && exp.payment_method !== "cash") return false;
      if (filter === "bank" && exp.payment_method === "cash") return false;
      if (filter === "mine" && exp.user_id !== profile.id) return false;
      if (filter === "shared" && exp.is_private) return false;
      if (memberFilterId && exp.user_id !== memberFilterId) return false;

      if (q) {
        const jarName = exp.jar_id
          ? jarMap.get(exp.jar_id)?.name || ""
          : "";
        const authorName =
          exp.user_id === profile.id
            ? "you"
            : memberMap.get(exp.user_id)?.full_name || "";
        const haystack =
          `${exp.category} ${exp.note || ""} ${jarName} ${authorName} ${exp.amount
            }`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    filter,
    jarMap,
    memberFilterId,
    memberMap,
    monthExpenses,
    profile.id,
    query,
    todayIso,
    weekStartIso,
  ]);

  // Group chronologically under sticky date headers: Today, Yesterday, Earlier This Week, or formatted date
  const groupByDay = (visibleExpenses: Expense[]) => {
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
            : dateIso >= weekStartIso
              ? `Earlier This Week • ${formatShortDate(dateIso)}`
              : formatShortDate(dateIso);
      // Full day, even when only some of its spends are visible
      const dayTotal = filteredExpenses
        .filter((e) => e.expense_date === dateIso)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      groups.push({ dateIso, label, dayTotal, items });
    }

    return groups;
  };

  const primaryFilterChips: Array<{ id: ActivityFilter; label: string }> = [
    { id: "all", label: "All" },
    { id: "week", label: "This Week" },
    { id: "today", label: "Today" },
  ];

  const secondaryFilterChips: Array<{ id: ActivityFilter; label: string }> = [
    { id: "mine", label: "My Entries" },
    { id: "shared", label: "Shared" },
    { id: "cash", label: "Cash" },
    { id: "bank", label: "Bank" },
  ];

  const secondaryCount =
    secondaryFilterChips.length + (members.length > 1 ? members.length : 0);

  const activeSecondaryLabel = useMemo(() => {
    if (memberFilterId) {
      if (memberFilterId === profile.id) return "Me";
      return (memberMap.get(memberFilterId)?.full_name || "Member").split(" ")[0];
    }
    const found = secondaryFilterChips.find((c) => c.id === filter);
    return found ? found.label : null;
  }, [filter, memberFilterId, memberMap, profile.id]);

  return (
    <Card className={`flex flex-col ${className ?? ""}`}>
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Recent Family Spends</CardTitle>
            <p className="text-xs font-normal text-[#000000]/75">
              {monthExpenses.length}{" "}
              {monthExpenses.length === 1 ? "spend" : "spends"} this month
            </p>
          </div>

          <button
            type="button"
            onClick={onAddClick}
            className={buttonVariants({ size: "sm" })}
          >
            <Plus className="h-4 w-4" />
            Add Spend
          </button>
        </div>

        {/* Unified Search Input + Scrollable Filter & Member Pills */}
        {monthExpenses.length > 0 && (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#000000]/50" />
              <Input
                placeholder="Search milk, groceries, family member, amount..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-[44px] pl-10 pr-10 text-sm"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute right-1 top-0.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#000000]/60 hover:text-[#000000]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Primary Pills + Expandable "+N more" Drawer (Zero Hidden Scroll) */}
            <div className="space-y-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {primaryFilterChips.map((chip) => {
                  const active = filter === chip.id && !memberFilterId;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setFilter(chip.id);
                        setMemberFilterId(null);
                        setShowAll(false);
                      }}
                      className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${active
                          ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                          : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:bg-[#FFFFFF]"
                        }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  aria-expanded={showAllFilters}
                  onClick={() => setShowAllFilters((prev) => !prev)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition-colors ${!showAllFilters && activeSecondaryLabel
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#9e0059]/30 bg-[#9e0059]/10 text-[#9e0059] hover:bg-[#9e0059]/15"
                    }`}
                >
                  <span>
                    {showAllFilters
                      ? "Less"
                      : activeSecondaryLabel
                        ? `${activeSecondaryLabel} • +${secondaryCount - 1}`
                        : `+${secondaryCount} more`}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showAllFilters ? "rotate-180" : ""
                      }`}
                  />
                </button>
              </div>

              <Collapse open={showAllFilters}>
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  {secondaryFilterChips.map((chip) => {
                    const active = filter === chip.id && !memberFilterId;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          setFilter(chip.id);
                          setMemberFilterId(null);
                          setShowAll(false);
                        }}
                        className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${active
                            ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                            : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:bg-[#FFFFFF]"
                          }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}

                  {members.length > 1 &&
                    members.map((m, idx) => {
                      const selected = memberFilterId === m.id;
                      const shortName =
                        m.id === profile.id
                          ? "Me"
                          : (m.full_name || "Member").split(" ")[0];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setMemberFilterId((prev) =>
                              prev === m.id ? null : m.id
                            );
                            setFilter("all");
                            setShowAll(false);
                          }}
                          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 text-xs font-medium transition-colors ${selected
                              ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                              : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                            }`}
                        >
                          <MemberAvatar
                            member={m}
                            colorIndex={idx}
                            size="xs"
                            isCurrentUser={false}
                          />
                          <span>{shortName}</span>
                        </button>
                      );
                    })}
                </div>
              </Collapse>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {monthExpenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No expenses logged this month yet"
            description="Keep your family budget crystal clear - tap below to log your first grocery, milk, or bill spend in 3 seconds."
            actionLabel="Log your first expense"
            onAction={onAddClick}
          />
        ) : filteredExpenses.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching expenses found"
            description="No spends match your current filter or search term."
            actionLabel="Reset filters"
            onAction={() => {
              setFilter("all");
              setMemberFilterId(null);
              setQuery("");
            }}
          />
        ) : (
          <>
            <SmoothList all={showAll}>
              {(all) => (
                <div className="space-y-4 md:max-h-[480px] md:overflow-y-auto md:pr-1">
                  {groupByDay(
                    all
                      ? filteredExpenses
                      : filteredExpenses.slice(0, COLLAPSED_LIMIT)
                  ).map((group) => (
                    <StickyDateGroup
                      key={group.dateIso}
                      label={group.label}
                      totalAmount={group.dayTotal}
                      stickyTopClass="top-[66px] md:top-0"
                    >
                      <div className="divide-y divide-dashed divide-[#DFE3E8]">
                        {group.items.map((expense) => {
                          const author = memberMap.get(expense.user_id);
                          const authorIndex = members.findIndex(
                            (m) => m.id === expense.user_id
                          );
                          const jar = expense.jar_id
                            ? jarMap.get(expense.jar_id)
                            : null;
                          const jarLabel = jar?.name || expense.category;
                          const isCash = expense.payment_method === "cash";
                          const theme = getCategoryTheme(jarLabel);
                          const isOwn = expense.user_id === profile.id;
                          const isOpen = openExpenseId === expense.id;
                          const detailsId = `spend-details-${expense.id}`;

                          return (
                            <div key={expense.id}>
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                aria-controls={detailsId}
                                onClick={() =>
                                  setOpenExpenseId(isOpen ? null : expense.id)
                                }
                                className="flex w-full items-center justify-between gap-3 rounded-xl py-2.5 text-left transition-colors hover:bg-[#F8F9FA]"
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
                                      {expense.note ? ` - ${expense.note}` : ""}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-normal text-[#000000]">
                                      <MemberAvatar
                                        member={author}
                                        colorIndex={
                                          authorIndex >= 0 ? authorIndex : undefined
                                        }
                                        size="xs"
                                        showName
                                        isCurrentUser={expense.user_id === profile.id}
                                      />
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
                                      <ReplyMarks spend={expense} />
                                    </div>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="text-sm font-medium tabular-nums text-[#000000]">
                                    {formatCurrency(Number(expense.amount))}
                                  </span>

                                  <ChevronDown
                                    className={`h-4 w-4 text-[#919EAB] transition-transform ${isOpen ? "rotate-180" : ""}`}
                                  />
                                </div>
                              </button>

                              <Collapse open={isOpen} id={detailsId}>
                                <div className="mb-2.5 space-y-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1 break-words text-xs font-normal text-[#000000]">
                                      {formatShortDate(expense.expense_date)} •{" "}
                                      {expense.note || "No note added"}
                                      {!isOwn && (
                                        <p className="mt-0.5 text-[#000000]/70">
                                          Only the person who added this can delete it
                                        </p>
                                      )}
                                    </div>
                                    {isOwn && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenExpenseId(null);
                                          onDeleteExpense(expense);
                                        }}
                                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#c00c0c] transition-colors hover:bg-[#c00c0c]/10"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                  <SpendReplies spend={expense} />
                                </div>
                              </Collapse>
                            </div>
                          );
                        })}
                      </div>
                    </StickyDateGroup>
                  ))}
                </div>
              )}
            </SmoothList>

            {/* Smart Footer Controls */}
            {monthExpenses.length > COLLAPSED_LIMIT && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-3">
                {filteredExpenses.length > COLLAPSED_LIMIT && (
                  <button
                    type="button"
                    aria-expanded={showAll}
                    onClick={() => setShowAll((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3.5 text-xs font-medium text-[#000000] hover:bg-[#FFFFFF]"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showAll ? "rotate-180" : ""}`}
                    />
                    {showAll
                      ? "Show less"
                      : `See all (${filteredExpenses.length})`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onViewReportsClick}
                  className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-medium text-[#1e96fc] hover:bg-[#1e96fc]/10"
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
