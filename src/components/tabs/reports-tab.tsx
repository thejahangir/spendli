"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Lock,
  Share2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { BudgetJar, Expense, Household, Profile } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { getAvatarTheme, getCategoryTheme } from "@/lib/category-theme";
import {
  formatCurrency,
  formatShortDate,
  getMonthRange,
} from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { SummaryShareModal } from "@/components/summary-share-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface ReportsTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
}

export function ReportsTab({
  profile,
  household,
  members,
  jars,
}: ReportsTabProps) {
  // Offset in months from current month (0 = current month, -1 = last month, etc.)
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthExpenses, setMonthExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);

  const targetDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const range = useMemo(() => getMonthRange(targetDate), [targetDate]);

  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, idx) => {
      const offset = -idx;
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      return {
        offset,
        label: getMonthRange(d).label,
      };
    });
  }, []);

  const fetchMonthData = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("expenses")
        .select("*")
        .eq("household_id", household.id)
        .gte("expense_date", range.startIso)
        .lte("expense_date", range.endIso)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false });

      setMonthExpenses((data as Expense[]) || []);
    } finally {
      setLoading(false);
    }
  }, [household.id, range.endIso, range.startIso]);

  useEffect(() => {
    fetchMonthData();
  }, [fetchMonthData]);

  const sharedExpenses = monthExpenses.filter((e) => !e.is_private);
  const totalSharedSpent = sharedExpenses.reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  );
  const cashSpent = sharedExpenses
    .filter((e) => e.payment_method === "cash")
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const bankSpent = sharedExpenses
    .filter((e) => e.payment_method !== "cash")
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const myPrivateSpent = monthExpenses
    .filter((e) => e.is_private && e.user_id === profile.id)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const budgetLimit = Number(household.monthly_budget_limit || 0);
  const diff = budgetLimit - totalSharedSpent;
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const jarMap = new Map(jars.map((j) => [j.id, j]));

  return (
    <div className="space-y-6">
      {/* Month Selector Bar */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center sm:pt-6">
          <div>
            <h2 className="text-xl font-medium text-[#000000]">
              Past Months Summary
            </h2>
            <p className="text-sm font-normal text-[#000000]">
              See how much your family spent in earlier months
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label="Previous month"
              disabled={monthOffset <= -11}
              onClick={() => setMonthOffset((m) => m - 1)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA] disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <select
              aria-label="Select month"
              value={monthOffset}
              onChange={(e) => setMonthOffset(Number(e.target.value))}
              className="min-h-[48px] rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#000000] focus:border-[#390099] focus:outline-none"
            >
              {monthOptions.map((opt) => (
                <option key={opt.offset} value={opt.offset}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label="Next month"
              disabled={monthOffset >= 0}
              onClick={() => setMonthOffset((m) => m + 1)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA] disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => setShareOpen(true)}
            >
              <Share2 className="h-4 w-4 text-[#390099]" />
              Share Report
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5 sm:pt-6">
            <div>
              <p className="text-xs font-medium text-[#000000]">
                {range.label} Spend
              </p>
              <p className="mt-1 text-2xl font-medium text-[#000000]">
                {formatCurrency(totalSharedSpent)}
              </p>
              <p className="text-xs font-normal text-[#000000]">
                {sharedExpenses.length} shared entries
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5 sm:pt-6">
            <div>
              <p className="text-xs font-medium text-[#000000]">
                {diff >= 0 ? "Under Budget" : "Over Budget"}
              </p>
              <p
                className={`mt-1 text-2xl font-medium ${
                  diff >= 0 ? "text-[#9e0059]" : "text-[#ff0054]"
                }`}
              >
                {formatCurrency(Math.abs(diff))}
              </p>
              <p className="text-xs font-normal text-[#000000]">
                vs {formatCurrency(budgetLimit)} monthly budget
              </p>
            </div>
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                diff >= 0
                  ? "bg-[#9e0059]/10 text-[#9e0059]"
                  : "bg-[#ff0054]/10 text-[#ff0054]"
              }`}
            >
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5 sm:pt-6">
            <div>
              <p className="text-xs font-medium text-[#000000]">
                Cash vs Bank Spend
              </p>
              <p className="mt-1 text-base font-medium text-[#000000]">
                Cash: {formatCurrency(cashSpent)}
              </p>
              <p className="text-base font-medium text-[#000000]">
                Bank: {formatCurrency(bankSpent)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
              <Banknote className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5 sm:pt-6">
            <div>
              <p className="text-xs font-medium text-[#000000]">
                Your Private Pocket
              </p>
              <p className="mt-1 text-2xl font-medium text-[#000000]">
                {formatCurrency(myPrivateSpent)}
              </p>
              <p className="text-xs font-normal text-[#000000]">
                Only visible to you
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F8F9FA] text-[#000000]">
              <Lock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Breakdown & Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Jars & Member Totals */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Monthly Budgets — {range.label}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {jars.map((jar) => {
                const spent = sharedExpenses
                  .filter((e) => e.jar_id === jar.id)
                  .reduce((sum, e) => sum + Number(e.amount || 0), 0);
                const limit = Number(jar.monthly_limit || 0);
                const pct = limit > 0 ? (spent / limit) * 100 : 0;
                const isHigh = pct > 85;
                const theme = getCategoryTheme(jar.name);
                return (
                  <div key={jar.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="flex items-center gap-2 text-[#000000]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: isHigh ? "#ff0054" : theme.color }}
                        />
                        {jar.name}
                      </span>
                      <span
                        className={isHigh ? "text-[#ff0054]" : "text-[#000000]"}
                      >
                        {formatCurrency(spent)} / {formatCurrency(limit)}
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      indicatorColor={isHigh ? "#ff0054" : theme.color}
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Member Spending</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-dashed divide-[#919EAB]/25">
              {members.map((member, idx) => {
                const spent = sharedExpenses
                  .filter((e) => e.user_id === member.id)
                  .reduce((sum, e) => sum + Number(e.amount || 0), 0);
                const avatarTheme = getAvatarTheme(idx);
                const initial = (member.full_name || "F").charAt(0).toUpperCase();
                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0 text-sm"
                  >
                    <span className="flex items-center gap-2.5 font-medium text-[#000000]">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium ring-1 ${avatarTheme}`}
                      >
                        {initial}
                      </span>
                      <span>
                        {member.full_name || "Family Member"}
                        {member.id === profile.id ? " (You)" : ""}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums text-[#000000]">
                      {formatCurrency(spent)}
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right 7 Cols: Full Month Expense Details */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle>All Expenses — {range.label}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-10 text-center text-sm font-normal text-[#000000]">
                Loading {range.label} report...
              </p>
            ) : monthExpenses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#919EAB]/35 bg-[#F8F9FA] py-10 text-center">
                <p className="text-base font-medium text-[#000000]">
                  No expenses recorded for {range.label}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-dashed divide-[#919EAB]/25">
                {monthExpenses.map((expense) => {
                  const who =
                    expense.user_id === profile.id
                      ? "You"
                      : memberMap.get(expense.user_id)?.full_name || "Family";
                  const jar = expense.jar_id
                    ? jarMap.get(expense.jar_id)
                    : null;
                  const isCash = expense.payment_method === "cash";
                  const theme = getCategoryTheme(jar?.name || expense.category);

                  return (
                    <div
                      key={expense.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${theme.bgClass} ${theme.textClass}`}
                        >
                          <CategoryIcon name={jar?.icon} className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium text-[#000000]">
                              {jar?.name || expense.category}
                              {expense.note ? ` — ${expense.note}` : ""}
                            </p>
                            {expense.is_private && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#000000]">
                                <Lock className="h-3 w-3" />
                                Private
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-normal text-[#000000]">
                            {who} • {formatShortDate(expense.expense_date)} •{" "}
                            <span className="inline-flex items-center gap-1">
                              {isCash ? (
                                <Banknote className="inline h-3 w-3 text-[#9e0059]" />
                              ) : (
                                <Landmark className="inline h-3 w-3 text-[#390099]" />
                              )}
                              {isCash ? "Cash" : "Bank"}
                            </span>
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-medium text-[#000000]">
                        {formatCurrency(Number(expense.amount || 0))}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <SummaryShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        household={household}
        monthLabel={range.label}
        jars={jars}
        monthExpenses={monthExpenses}
        members={members}
      />
    </div>
  );
}
