"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Landmark,
  Lock,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type {
  AISuggestion,
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  MarketRequest,
  PantryCycle,
  PaymentMethod,
  Profile,
  RecurringSubscription,
  ShoppingItem,
  Vendor,
} from "@/types/database";
import {
  adjustHouseholdBalances,
  deductPurseForExpense,
  findJarByHints,
} from "@/lib/household-actions";
import { getCategoryTheme } from "@/lib/category-theme";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { MonthEndCelebrationCard } from "@/components/month-end-celebration-card";
import { PantryRefillCard } from "@/components/pantry-refill-card";
import { PurseBalanceCards } from "@/components/purse-balance-cards";
import { RainyDayCard } from "@/components/rainy-day-card";
import { RecentActivityCard } from "@/components/recent-activity-card";
import { SummaryShareModal } from "@/components/summary-share-modal";
import { UpcomingSubscriptionsCard } from "@/components/upcoming-subscriptions-card";
import { WeeklyBriefCard } from "@/components/weekly-brief-card";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

export type AppTabId =
  | "home"
  | "add"
  | "forecast"
  | "jars"
  | "vendors"
  | "shopping"
  | "market"
  | "reports"
  | "profile"
  | "family";

interface HomeTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  suggestions: AISuggestion[];
  vendors: Vendor[];
  shoppingList: ShoppingItem[];
  marketRequests: MarketRequest[];
  subscriptions?: RecurringSubscription[];
  pantryCycles?: PantryCycle[];
  goalJars?: GoalJar[];
  monthLabel: string;
  onNavigateTab: (tab: AppTabId) => void;
  onRefresh: () => Promise<void>;
}

const CHECKIN_OPTIONS = [
  { label: "Groceries", hints: ["grocer", "kitchen", "food"] },
  { label: "Milk", hints: ["grocer", "kitchen", "milk"] },
  { label: "Maid", hints: ["maid", "help", "daily"] },
];

export function HomeTab({
  profile,
  household,
  members,
  jars,
  monthExpenses,
  suggestions,
  vendors,
  shoppingList,
  marketRequests,
  subscriptions = [],
  pantryCycles = [],
  goalJars = [],
  monthLabel,
  onNavigateTab,
  onRefresh,
}: HomeTabProps) {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [optimisticDeletedIds, setOptimisticDeletedIds] = useState<
    Record<string, boolean>
  >({});
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const deleteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  // Clear pending delete timers on unmount
  useEffect(() => {
    const timers = deleteTimersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
    };
  }, []);

  // Daily Check-In state
  const todayIso = getTodayIso();
  const checkInKey = `spendli_checkin_${household.id}_${profile.id}_${todayIso}`;
  const [checkInDismissed, setCheckInDismissed] = useState(true);
  const [checkInCategory, setCheckInCategory] = useState<string | null>(null);
  const [checkInAmount, setCheckInAmount] = useState("150");
  const [checkInPurse, setCheckInPurse] = useState<PaymentMethod>("cash");
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const done = window.localStorage.getItem(checkInKey) === "done";
      setCheckInDismissed(done);
    }
  }, [checkInKey]);

  function dismissCheckInToday() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(checkInKey, "done");
    }
    setCheckInDismissed(true);
  }

  function openCheckInQuickLog(label: string) {
    setCheckInCategory(label);
    setCheckInAmount(label === "Milk" ? "60" : label === "Home Help" ? "200" : "250");
    setCheckInPurse("cash");
  }

  async function handleSaveQuickCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!checkInCategory) return;
    const amt = Number(checkInAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    const opt = CHECKIN_OPTIONS.find((o) => o.label === checkInCategory);
    const jarId = findJarByHints(jars, opt?.hints || ["kitchen", "grocer"]);

    setSavingCheckIn(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("expenses").insert({
        household_id: household.id,
        jar_id: jarId,
        user_id: profile.id,
        amount: amt,
        category: checkInCategory,
        note: `Evening check-in (${checkInCategory})`,
        expense_date: todayIso,
        is_recurring: false,
        is_private: false,
        payment_method: checkInPurse,
      });

      if (!error) {
        await deductPurseForExpense(household, amt, checkInPurse);
        pushFamilyAlert({
          householdId: household.id,
          ...expensePhoneAlert(
            profile.full_name,
            amt,
            checkInCategory,
            `Evening check-in (${checkInCategory})`
          ),
        });
        dismissCheckInToday();
        setCheckInCategory(null);
        await onRefresh();
      }
    } finally {
      setSavingCheckIn(false);
    }
  }

  const visibleMonthExpenses = monthExpenses.filter(
    (e) => !optimisticDeletedIds[e.id]
  );

  const sharedExpenses = visibleMonthExpenses.filter((e) => !e.is_private);
  const myPrivateTotal = visibleMonthExpenses
    .filter((e) => e.is_private && e.user_id === profile.id)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const totalSharedSpent = sharedExpenses.reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  );
  const budgetLimit = Number(household.monthly_budget_limit || 0);
  const spentPct = budgetLimit > 0 ? (totalSharedSpent / budgetLimit) * 100 : 0;
  const isBudgetHigh = spentPct > 85;
  const remaining = budgetLimit - totalSharedSpent;

  const warningJarsCount = jars.filter((jar) => {
    const spent = sharedExpenses
      .filter((e) => e.jar_id === jar.id)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return (
      jar.monthly_limit > 0 && (spent / Number(jar.monthly_limit)) * 100 > 85
    );
  }).length;

  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");
  const overdueBillsCount = pendingSuggestions.filter(
    (s) => s.expected_date <= todayIso
  ).length;
  const pendingBillsTotal = pendingSuggestions.reduce(
    (sum, s) => sum + Number(s.predicted_amount || 0),
    0
  );

  const unpaidVendorsCount = vendors.filter((v) => v.status === "unpaid").length;
  const toBuyCount = shoppingList.filter((s) => !s.is_checked).length;
  const openMarketRequests = marketRequests.filter(
    (r) => r.status !== "completed"
  );
  const openMarketItemsCount = openMarketRequests.reduce(
    (sum, r) =>
      sum + (r.market_request_items || []).filter((i) => !i.is_bought).length,
    0
  );

  function handleDeleteExpense(expense: Expense) {
    // 1. Optimistically remove expense immediately and offer 5-second Undo
    setOptimisticDeletedIds((prev) => ({ ...prev, [expense.id]: true }));

    const commitTimer = setTimeout(async () => {
      deleteTimersRef.current.delete(expense.id);
      setDeletingId(expense.id);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from("expenses")
          .delete()
          .eq("id", expense.id);
        if (error) {
          // Graceful rollback on failure
          setOptimisticDeletedIds((prev) => {
            const copy = { ...prev };
            delete copy[expense.id];
            return copy;
          });
          setUndoToast({
            id: `err-${expense.id}`,
            message: "Could not delete expense — restored.",
            tone: "error",
          });
          return;
        }
        const amt = Number(expense.amount || 0);
        if (amt > 0) {
          await adjustHouseholdBalances(household, {
            cashDelta: expense.payment_method === "cash" ? amt : 0,
            bankDelta: expense.payment_method !== "cash" ? amt : 0,
          });
        }
        await onRefresh();
      } catch {
        setOptimisticDeletedIds((prev) => {
          const copy = { ...prev };
          delete copy[expense.id];
          return copy;
        });
        setUndoToast({
          id: `err-${expense.id}`,
          message: "Network issue — restored deleted expense.",
          tone: "error",
        });
      } finally {
        setDeletingId(null);
      }
    }, 5000);

    deleteTimersRef.current.set(expense.id, commitTimer);

    setUndoToast({
      id: `del-${expense.id}-${Date.now()}`,
      message: `Removed ${expense.note || expense.category} (${formatCurrency(
        Number(expense.amount || 0)
      )})`,
      tone: "default",
      onUndo: () => {
        const t = deleteTimersRef.current.get(expense.id);
        if (t) {
          clearTimeout(t);
          deleteTimersRef.current.delete(expense.id);
        }
        setOptimisticDeletedIds((prev) => {
          const copy = { ...prev };
          delete copy[expense.id];
          return copy;
        });
      },
    });
  }

  const firstName = (profile.full_name || "Friend").split(" ")[0];
  const hourNow = new Date().getHours();
  const greeting =
    hourNow < 12 ? "Good morning" : hourNow < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex flex-1 flex-col gap-4 sm:gap-5 md:gap-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-[#000000]">
            {greeting}, {firstName}
          </h2>
          <p className="text-sm font-normal text-[#000000]/75">
            {household.name} • {monthLabel}
          </p>
        </div>
      </div>

      {/* Sunday Evening 60-Second Household Brief */}
      <WeeklyBriefCard
        householdId={household.id}
        profileId={profile.id}
        sundayBriefTime={profile.sunday_brief_time}
      />

      {/* Hero Row: Signature Luminous Gradient Monthly Overview + Quick Actions */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-stretch md:gap-6">
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff0054] p-5 text-[#FFFFFF] shadow-[0_14px_34px_-10px_rgba(57,0,153,0.45)] sm:p-6 md:col-span-8">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#ff5400]/25 blur-xl" />
          <div className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-[#9e0059]/30 blur-xl" />

          <div className="relative flex h-full flex-col justify-between space-y-4">
            <div className="flex items-start justify-between gap-2 sm:items-center sm:gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {household.name} • {monthLabel}
                </span>
                <p className="mt-1.5 text-xs font-normal text-white/85">
                  Family monthly spending so far
                </p>
              </div>
              <button
                type="button"
                aria-label="Share summary"
                onClick={() => setSummaryOpen(true)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/25 sm:h-10 sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs sm:font-medium"
              >
                <Share2 className="h-4 w-4" />
                <span className="hidden sm:inline">Share Summary</span>
              </button>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-3xl font-medium tracking-tight tabular-nums text-white sm:text-4xl">
                {formatCurrency(totalSharedSpent)}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium backdrop-blur-sm ${
                  remaining < 0 || isBudgetHigh
                    ? "bg-[#ff0054] text-white"
                    : "bg-[#9e0059] text-white"
                }`}
              >
                {remaining >= 0
                  ? `${formatCurrency(remaining)} left`
                  : `${formatCurrency(Math.abs(remaining))} over`}
              </span>
            </div>

            <div className="space-y-2">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, spentPct))}%`,
                    backgroundColor: isBudgetHigh ? "#fca5a5" : "#ffffff",
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-medium text-white/90">
                <span>{formatCurrency(totalSharedSpent)} spent</span>
                <span>{formatCurrency(budgetLimit)} monthly budget</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:col-span-4 md:flex md:h-full md:flex-col md:justify-center md:gap-3 md:rounded-[22px] md:border md:border-[#E6EAF0] md:bg-[#FFFFFF] md:p-5 md:shadow-[0_2px_12px_-2px_rgba(15,23,42,0.05)]">
          <Button
            type="button"
            size="lg"
            onClick={() => onNavigateTab("add")}
            className="w-full bg-gradient-to-r from-[#ff5400] to-[#ff5400] px-3 text-sm shadow-[0_6px_16px_rgba(255,84,0,0.28)] hover:opacity-95 sm:text-base"
          >
            <Plus className="h-5 w-5 shrink-0" />
            <span>Add Spend</span>
          </Button>
          <Button
            type="button"
            variant="green"
            size="lg"
            onClick={() => onNavigateTab("forecast")}
            className="w-full px-3 text-sm sm:text-base"
          >
            <Sparkles className="h-5 w-5 shrink-0" />
            <span className="md:hidden">Bills</span>
            <span className="hidden md:inline">Upcoming Bills</span>
          </Button>
        </div>
      </div>

      {/* Month close sits with the leftover the family just saw in the overview */}
      <MonthEndCelebrationCard
        household={household}
        goalJars={goalJars}
        totalSharedSpent={totalSharedSpent}
        monthLabel={monthLabel}
        onRefresh={onRefresh}
      />

      {/* Zero-Typing Daily Evening Check-In Card */}
      {!checkInDismissed && (
        <Card className="bg-[#FFFFFF]">
          <CardContent className="space-y-3 px-4 pb-3.5 pt-3.5 sm:px-6 sm:pb-5 sm:pt-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#390099]/10 px-2.5 py-0.5 text-xs font-medium text-[#390099]">
                  Today&apos;s Spend?
                </span>
                <h3 className="mt-1 text-sm font-medium text-[#000000] sm:mt-1.5 sm:text-base">
                  Did you spend anything today?
                </h3>
              </div>
              <button
                type="button"
                aria-label="Dismiss check-in"
                onClick={dismissCheckInToday}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#000000] hover:bg-[#F8F9FA] sm:h-11 sm:w-11"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {CHECKIN_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => openCheckInQuickLog(opt.label)}
                  className="min-h-[44px] rounded-xl border border-[#390099]/40 bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#000000] transition-colors hover:bg-[#390099] hover:text-[#FFFFFF] sm:min-h-[48px] sm:px-4 sm:text-sm"
                >
                  + {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={dismissCheckInToday}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#9e0059]/35 bg-[#9e0059]/10 px-3 py-2 text-xs font-medium text-[#9e0059] transition-colors hover:bg-[#9e0059] hover:text-[#FFFFFF] sm:min-h-[48px] sm:px-4 sm:text-sm"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>No Spend Today</span>
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      <UpcomingSubscriptionsCard
        subscriptions={subscriptions}
        onRefresh={onRefresh}
        variant="home"
      />

      <PantryRefillCard
        profile={profile}
        household={household}
        pantryCycles={pantryCycles}
        marketRequests={marketRequests}
        onRefresh={onRefresh}
      />

      {/* Row 1: Fluid Minimals KPI Summary Cards (2x2 fintech bento on mobile, 4-col on desktop) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-6">
        <Card>
          <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
            <div className="flex items-center justify-between sm:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]">
                <Wallet className="h-4 w-4" />
              </div>
              <span className="rounded-full bg-[#390099]/10 px-2 py-0.5 text-[10px] font-medium text-[#390099]">
                {Math.round(spentPct)}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#000000]">
                Spent This Month
              </p>
              <p className="mt-1 text-xl font-medium tracking-tight tabular-nums text-[#000000] sm:mt-1.5 sm:text-2xl">
                {formatCurrency(totalSharedSpent)}
              </p>
              <p className="mt-0.5 text-[11px] font-normal text-[#000000] sm:mt-1 sm:text-xs">
                out of {formatCurrency(budgetLimit)}
              </p>
            </div>
            <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#390099]/10 text-[#390099] sm:flex">
              <Wallet className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
            <div className="flex items-center justify-between sm:hidden">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  remaining < 0 || isBudgetHigh
                    ? "bg-[#ff0054]/10 text-[#ff0054]"
                    : "bg-[#9e0059]/10 text-[#9e0059]"
                }`}
              >
                <TrendingUp className="h-4 w-4" />
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  remaining < 0 || isBudgetHigh
                    ? "bg-[#ff0054]/10 text-[#ff0054]"
                    : "bg-[#9e0059]/10 text-[#9e0059]"
                }`}
              >
                {remaining >= 0 ? "Left" : "Over"}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#000000]">
                {remaining >= 0 ? "Money Left" : "Spent Extra"}
              </p>
              <p
                className={`mt-1 text-xl font-medium tracking-tight tabular-nums sm:mt-1.5 sm:text-2xl ${
                  remaining < 0 || isBudgetHigh
                    ? "text-[#ff0054]"
                    : "text-[#9e0059]"
                }`}
              >
                {formatCurrency(Math.abs(remaining))}
              </p>
              <p className="mt-0.5 text-[11px] font-normal text-[#000000] sm:mt-1 sm:text-xs">
                {Math.round(spentPct)}% used so far
              </p>
            </div>
            <div
              className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:flex ${
                remaining < 0 || isBudgetHigh
                  ? "bg-[#ff0054]/10 text-[#ff0054]"
                  : "bg-[#9e0059]/10 text-[#9e0059]"
              }`}
            >
              <TrendingUp className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <button
          type="button"
          onClick={() => onNavigateTab("jars")}
          className="text-left"
        >
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              <div className="flex items-center justify-between sm:hidden">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    warningJarsCount > 0
                      ? "bg-[#ff0054]/10 text-[#ff0054]"
                      : "bg-[#9e0059]/10 text-[#9e0059]"
                  }`}
                >
                  <Package className="h-4 w-4" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#919EAB]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#000000]">
                  Monthly Budgets
                </p>
                <p className="mt-1 text-xl font-medium tracking-tight text-[#000000] sm:mt-1.5 sm:text-2xl">
                  {jars.length} Budgets
                </p>
                <p
                  className={`mt-0.5 text-[11px] font-medium sm:mt-1 sm:text-xs ${
                    warningJarsCount > 0 ? "text-[#ff0054]" : "text-[#9e0059]"
                  }`}
                >
                  {warningJarsCount > 0
                    ? `${warningJarsCount} almost full`
                    : "All okay"}
                </p>
              </div>
              <div
                className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:flex ${
                  warningJarsCount > 0
                    ? "bg-[#ff0054]/10 text-[#ff0054]"
                    : "bg-[#9e0059]/10 text-[#9e0059]"
                }`}
              >
                <Package className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("forecast")}
          className="text-left"
        >
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              <div className="flex items-center justify-between sm:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff5400]/10 text-[#ff5400]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#919EAB]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#000000]">
                  Expected Bills
                </p>
                <p className="mt-1 text-xl font-medium tracking-tight text-[#000000] sm:mt-1.5 sm:text-2xl">
                  {pendingSuggestions.length} Bills
                </p>
                <p
                  className={`mt-0.5 text-[11px] font-medium sm:mt-1 sm:text-xs ${
                    overdueBillsCount > 0
                      ? "text-[#ff0054]"
                      : "text-[#9e0059]"
                  }`}
                >
                  {overdueBillsCount > 0
                    ? `${overdueBillsCount} due now`
                    : pendingSuggestions.length > 0
                    ? `~${formatCurrency(pendingBillsTotal)}`
                    : "Tap to see bills"}
                </p>
              </div>
              <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ff5400]/10 text-[#ff5400] sm:flex">
                <Sparkles className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Row 2: Unified Purse, Bank & Rainy Day Row */}
      <PurseBalanceCards
        household={household}
        onRefresh={onRefresh}
        rainyDaySlot={
          <RainyDayCard
            household={household}
            onRefresh={onRefresh}
            variant="tile"
          />
        }
      />

      {/* Row 3: Quick Cards for Market Requests, Helpers Diary & Shopping List */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigateTab("market")}
          className="text-left"
        >
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardContent className="flex h-full items-center justify-between gap-3 px-4 pb-3.5 pt-3.5 sm:px-6 sm:pb-5 sm:pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ff5400]/10 text-[#ff5400] sm:h-11 sm:w-11">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#000000] sm:text-base">
                    Bring Home
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    Ask family to bring things from outside
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  openMarketRequests.length > 0
                    ? "bg-[#ff0054] text-[#FFFFFF]"
                    : "bg-[#390099]/10 text-[#390099]"
                }`}
              >
                {openMarketRequests.length > 0
                  ? `${openMarketItemsCount || openMarketRequests.length} to buy`
                  : "Send list"}
              </span>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("vendors")}
          className="text-left"
        >
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardContent className="flex h-full items-center justify-between gap-3 px-4 pb-3.5 pt-3.5 sm:px-6 sm:pb-5 sm:pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059] sm:h-11 sm:w-11">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#000000] sm:text-base">
                    Bill &amp; Payment
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    Maid, milkman, newspaper &amp; monthly pay
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  unpaidVendorsCount > 0
                    ? "bg-[#ff0054] text-[#FFFFFF]"
                    : "bg-[#9e0059]/10 text-[#9e0059]"
                }`}
              >
                {unpaidVendorsCount > 0
                  ? `${unpaidVendorsCount} unpaid`
                  : vendors.length > 0
                  ? "All paid"
                  : "Open"}
              </span>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("shopping")}
          className="text-left"
        >
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardContent className="flex h-full items-center justify-between gap-3 px-4 pb-3.5 pt-3.5 sm:px-6 sm:pb-5 sm:pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ff5400]/10 text-[#ff5400] sm:h-11 sm:w-11">
                  <ShoppingCart className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#000000] sm:text-base">
                    Shopping List
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    Tick items bought &amp; add to kitchen spend
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#390099]/10 px-3 py-1 text-xs font-medium text-[#390099]">
                {toBuyCount} to buy
              </span>
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Row 4: Fluid 12-Column Main Dashboard Split */}
      <div className="grid flex-1 grid-cols-1 gap-6 md:grid-cols-12 md:items-stretch">
        {/* Left 8 Columns: Recent Family Activity */}
        <div className="flex flex-col gap-6 md:col-span-8">
          <RecentActivityCard
            profile={profile}
            members={members}
            jars={jars}
            monthExpenses={visibleMonthExpenses}
            deletingId={deletingId}
            onDeleteExpense={handleDeleteExpense}
            onAddClick={() => onNavigateTab("add")}
            onViewReportsClick={() => onNavigateTab("reports")}
            className="flex-1"
          />
        </div>

        {/* Right 4 Columns: Alerts & Top Jars Snapshot */}
        <div className="flex flex-col gap-6 md:col-span-4">

          {(warningJarsCount > 0 || overdueBillsCount > 0) && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-[#ff0054]">
                  <AlertTriangle className="h-5 w-5" />
                  Important Alerts
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {warningJarsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab("jars")}
                    className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-[#ff0054]/5 px-3.5 py-2.5 text-left text-sm font-medium text-[#ff0054] hover:bg-[#ff0054]/10"
                  >
                    <span>
                      {warningJarsCount}{" "}
                      {warningJarsCount === 1 ? "budget" : "budgets"} almost full
                    </span>
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                )}
                {overdueBillsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab("forecast")}
                    className="flex min-h-[48px] w-full items-center justify-between rounded-xl bg-[#ff0054]/5 px-3.5 py-2.5 text-left text-sm font-medium text-[#ff0054] hover:bg-[#ff0054]/10"
                  >
                    <span>
                      {overdueBillsCount}{" "}
                      {overdueBillsCount === 1 ? "bill" : "bills"} due now
                    </span>
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                )}
              </CardContent>
            </Card>
          )}

          <Card className="flex flex-1 flex-col">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle>Top Monthly Budgets</CardTitle>
              <button
                type="button"
                onClick={() => onNavigateTab("jars")}
                className="text-xs font-medium text-[#390099] hover:underline"
              >
                View all
              </button>
            </CardHeader>
            <CardContent className="flex-1 space-y-4">
              {jars.slice(0, 4).map((jar) => {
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
                      <span className="flex items-center gap-2 truncate text-[#000000]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: isHigh ? "#ff0054" : theme.color }}
                        />
                        <span className="truncate">{jar.name}</span>
                      </span>
                      <span
                        className={`tabular-nums ${
                          isHigh ? "text-[#ff0054]" : "text-[#000000]"
                        }`}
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

              {myPrivateTotal > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-[#919EAB]/30 bg-[#F8F9FA] px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#000000]">
                    <Lock className="h-3.5 w-3.5 text-[#390099]" />
                    Your Private Pocket
                  </span>
                  <span className="font-medium text-[#000000]">
                    {formatCurrency(myPrivateTotal)}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Zero-Typing Daily Check-In Quick Amount Modal */}
      <Dialog
        open={Boolean(checkInCategory)}
        onOpenChange={(open) => !open && setCheckInCategory(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Log: {checkInCategory}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveQuickCheckIn} className="mt-3 space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {[50, 100, 200, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCheckInAmount(String(preset))}
                  className={`min-h-[48px] rounded-xl border text-sm font-medium ${
                    Number(checkInAmount) === preset
                      ? "border-[#390099] bg-[#390099] text-[#FFFFFF]"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  ₹{preset}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="checkInAmt">Amount (₹)</Label>
              <Input
                id="checkInAmt"
                type="number"
                inputMode="decimal"
                min="1"
                value={checkInAmount}
                onChange={(e) => setCheckInAmount(e.target.value)}
                className="text-2xl font-medium"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCheckInPurse("cash")}
                className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-medium ${
                  checkInPurse === "cash"
                    ? "border-[#390099] bg-[#390099] text-[#FFFFFF]"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                <Banknote className="h-4 w-4" />
                Cash in Hand
              </button>
              <button
                type="button"
                onClick={() => setCheckInPurse("bank")}
                className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-medium ${
                  checkInPurse === "bank"
                    ? "border-[#390099] bg-[#390099] text-[#FFFFFF]"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                <Landmark className="h-4 w-4" />
                Bank & Online
              </button>
            </div>

            <Button
              type="submit"
              variant="green"
              size="lg"
              className="w-full"
              disabled={savingCheckIn}
            >
              {savingCheckIn ? "Saving..." : "Save Spend"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <SummaryShareModal
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        household={household}
        monthLabel={monthLabel}
        jars={jars}
        monthExpenses={visibleMonthExpenses}
        members={members}
      />

      <UndoToast toast={undoToast} onDismiss={() => setUndoToast(null)} />
    </div>
  );
}
