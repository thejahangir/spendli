"use client";

import { useEffect, useState } from "react";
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
  ShoppingItem,
  Vendor,
} from "@/types/database";
import { getCheckInOptions, type CheckInOption } from "@/lib/check-in-options";
import { deductPurseForExpense } from "@/lib/household-actions";
import { getCategoryTheme } from "@/lib/category-theme";
import { getUpcomingRefillItems } from "@/lib/smart-saving-helpers";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { createRecordId } from "@/lib/add-spend-helpers";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { AskNote } from "@/components/big-spends/ask-note";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import { FirstStepsCard } from "@/components/first-steps-card";
import { MonthEndCelebrationCard } from "@/components/month-end-celebration-card";
import { NeedsAttentionCard } from "@/components/needs-attention-card";
import { PantryRefillItem } from "@/components/pantry-refill-item";
import { PurseBalanceCards } from "@/components/purse-balance-cards";
import { RainyDayCard } from "@/components/rainy-day-card";
import { RecentActivityCard } from "@/components/recent-activity-card";
import { SummaryShareModal } from "@/components/summary-share-modal";
import { BillMatchNote, BillReminder } from "@/components/bills/bill-notes";
import {
  isReminded,
  matchId,
  type BillMatch,
  type BillView,
} from "@/lib/bills";
import { WeeklyBriefCard } from "@/components/weekly-brief-card";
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
  | "family"
  | "about";

interface HomeTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  recentExpenses: Expense[];
  suggestions: AISuggestion[];
  vendors: Vendor[];
  shoppingList: ShoppingItem[];
  marketRequests: MarketRequest[];
  billViews: BillView[];
  billMatches: BillMatch[];
  onNotThisBill: (id: string) => void;
  onOpenBill: (id: string) => void;
  pantryCycles?: PantryCycle[];
  goalJars?: GoalJar[];
  monthLabel: string;
  onNavigateTab: (tab: AppTabId) => void;
  onOpenBudget: (jarId: string) => void;
  onDeleteExpense: (expense: Expense) => void;
  onRefresh: () => Promise<void>;
}

const CHECKIN_START_HOUR = 17; // 5 PM

export function HomeTab({
  profile,
  household,
  members,
  jars,
  monthExpenses,
  recentExpenses,
  suggestions,
  vendors,
  shoppingList,
  marketRequests,
  billViews,
  billMatches,
  onNotThisBill,
  onOpenBill,
  pantryCycles = [],
  goalJars = [],
  monthLabel,
  onNavigateTab,
  onOpenBudget,
  onDeleteExpense,
  onRefresh,
}: HomeTabProps) {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const bigSpends = useBigSpends();

  // Keep the clock fresh so the evening check-in appears even if the app stays open
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Daily Check-In state
  const todayIso = getTodayIso();
  const checkInKey = `spendli_checkin_${household.id}_${profile.id}_${todayIso}`;
  const [checkInDismissed, setCheckInDismissed] = useState(true);
  const [checkInOption, setCheckInOption] = useState<CheckInOption | null>(
    null
  );
  const [checkInAmount, setCheckInAmount] = useState("");
  const [checkInError, setCheckInError] = useState<string | null>(null);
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

  // Closed alerts stay hidden for today, unless the number of problems goes up
  const alertsKey = `spendli_alerts_${household.id}_${profile.id}_${todayIso}`;
  const [closedAlerts, setClosedAlerts] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      setClosedAlerts(
        JSON.parse(window.localStorage.getItem(alertsKey) || "{}") || {}
      );
    } catch {
      setClosedAlerts({});
    }
  }, [alertsKey]);

  function closeAlert(tab: AppTabId, count: number) {
    const next = { ...closedAlerts, [tab]: count };
    setClosedAlerts(next);
    try {
      window.localStorage.setItem(alertsKey, JSON.stringify(next));
    } catch {
      // Storage unavailable: the alert still closes until the page reloads
    }
  }

  function openCheckInQuickLog(option: CheckInOption) {
    setCheckInOption(option);
    setCheckInAmount(String(option.amount));
    setCheckInPurse("cash");
    setCheckInError(null);
  }

  async function handleSaveQuickCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!checkInOption) return;
    const amt = Number(checkInAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    const { label, category, item, jarId } = checkInOption;
    const note = item || `Evening check-in (${label})`;

    setSavingCheckIn(true);
    setCheckInError(null);
    const spendId = createRecordId();
    try {
      const { error } = await createClient().from("expenses").insert({
        id: spendId,
        household_id: household.id,
        jar_id: jarId,
        user_id: profile.id,
        amount: amt,
        category,
        note,
        expense_date: todayIso,
        is_recurring: false,
        is_private: false,
        payment_method: checkInPurse,
      });
      if (error) throw error;
    } catch {
      setCheckInError(
        "Could not save this spend. Please check your internet and try again."
      );
      setSavingCheckIn(false);
      return;
    }

    // Saved: close now so a slow refresh can never lead to a second entry
    dismissCheckInToday();
    setCheckInOption(null);
    pushFamilyAlert({
      householdId: household.id,
      ...expensePhoneAlert(profile.full_name, amt, category, note, spendId),
    });
    try {
      await deductPurseForExpense(household, amt, checkInPurse);
      await onRefresh();
    } finally {
      setSavingCheckIn(false);
    }
  }

  const sharedExpenses = monthExpenses.filter((e) => !e.is_private);
  const myPrivateTotal = monthExpenses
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

  const hasBudget = budgetLimit > 0;
  const daysLeftInMonth =
    new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() -
    now.getDate() +
    1;
  const isLastDay = daysLeftInMonth === 1;
  const dailyGuide = formatCurrency(
    Math.floor(Math.max(0, remaining) / daysLeftInMonth)
  );
  const budgetHint =
    remaining < 0
      ? isLastDay
        ? "Try to buy only what you need today, the last day of the month."
        : `Try to buy only what you need for the next ${daysLeftInMonth} days.`
      : isLastDay
        ? `${dailyGuide} for today, the last day of the month.`
        : `About ${dailyGuide} a day for the next ${daysLeftInMonth} days.`;

  const budgetsByFullness = jars
    .map((jar) => {
      const spent = sharedExpenses
        .filter((e) => e.jar_id === jar.id)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const limit = Number(jar.monthly_limit || 0);
      return { jar, spent, limit, pct: limit > 0 ? (spent / limit) * 100 : 0 };
    })
    .sort((a, b) => b.pct - a.pct || b.spent - a.spent);
  const warningJarsCount = budgetsByFullness.filter((b) => b.pct > 85).length;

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

  const firstName = (profile.full_name || "Friend").split(" ")[0];
  const hourNow = now.getHours();
  const greeting =
    hourNow < 12 ? "Good morning" : hourNow < 17 ? "Good afternoon" : "Good evening";

  const showCheckIn =
    !checkInDismissed &&
    hourNow >= CHECKIN_START_HOUR &&
    !monthExpenses.some(
      (e) => e.user_id === profile.id && e.expense_date === todayIso
    );

  const matchedBills = new Set(billMatches.map((m) => m.view.bill.id));
  const remindedBills = billViews.filter(
    (v) => isReminded(v) && !matchedBills.has(v.bill.id)
  );

  // Gone once I have answered. My own stay until I bought it, or not.
  const openAsks = (bigSpends?.asks ?? []).filter(
    (ask) =>
      ask.asked_by === profile.id ||
      !ask.answers.some((a) => a.user_id === profile.id)
  );

  const attentionItems = [
    ...openAsks.map((ask) => ({
      key: `ask-${ask.id}`,
      node: <AskNote ask={ask} />,
    })),
    ...(showCheckIn ? [{ key: "check-in", node: renderCheckIn() }] : []),
    ...billMatches.map((match) => ({
      key: `match-${matchId(match)}`,
      node: (
        <BillMatchNote match={match} onNo={onNotThisBill} onRefresh={onRefresh} />
      ),
    })),
    ...remindedBills.map((view) => ({
      key: `bill-${view.bill.id}`,
      node: <BillReminder view={view} onOpen={() => onOpenBill(view.bill.id)} />,
    })),
    ...getUpcomingRefillItems(pantryCycles).map((cycle) => ({
      key: `refill-${cycle.id}`,
      node: (
        <PantryRefillItem
          cycle={cycle}
          profile={profile}
          household={household}
          marketRequests={marketRequests}
          onRefresh={onRefresh}
        />
      ),
    })),
  ];

  function renderCheckIn() {
    return (
      <div className="space-y-2.5 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-[#000000]">
            Did you spend anything today?
          </p>
          <button
            type="button"
            aria-label="Close today's check-in"
            onClick={dismissCheckInToday}
            className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000] hover:bg-[#FFFFFF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {getCheckInOptions(recentExpenses, jars).map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => openCheckInQuickLog(opt)}
              className="min-h-[44px] truncate rounded-full border border-[#390099]/40 bg-[#FFFFFF] px-3 text-xs font-medium text-[#000000] transition-colors hover:bg-[#390099] hover:text-[#FFFFFF]"
            >
              + {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={dismissCheckInToday}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#9e0059]/35 bg-[#9e0059]/10 px-3 text-xs font-medium text-[#9e0059] transition-colors hover:bg-[#9e0059] hover:text-[#FFFFFF]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            No Spend Today
          </button>
        </div>
      </div>
    );
  }

  const alerts: Array<{ text: string; tab: AppTabId; count: number }> = [];
  if (overdueBillsCount > (closedAlerts.forecast ?? 0)) {
    alerts.push({
      text: `${overdueBillsCount} ${
        overdueBillsCount === 1 ? "bill" : "bills"
      } due now`,
      tab: "forecast",
      count: overdueBillsCount,
    });
  }
  if (warningJarsCount > (closedAlerts.jars ?? 0)) {
    alerts.push({
      text: `${warningJarsCount} ${
        warningJarsCount === 1 ? "budget" : "budgets"
      } almost full or over`,
      tab: "jars",
      count: warningJarsCount,
    });
  }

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

      {/* Important alerts come first so nobody misses them */}
      {alerts.length > 0 && (
        <div
          role="region"
          aria-label="Important alerts"
          className="flex flex-col gap-2 sm:flex-row"
        >
          {alerts.map((alert) => (
            <div
              key={alert.tab}
              className="flex flex-1 items-center rounded-xl border border-[#ff0054]/30 bg-[#ff0054]/10 text-[#ff0054]"
            >
              <button
                type="button"
                onClick={() => onNavigateTab(alert.tab)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-l-xl py-2 pl-3.5 pr-2 text-left text-sm font-medium transition-colors hover:bg-[#ff0054]/10"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="flex-1">{alert.text}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                aria-label={`Close alert: ${alert.text}`}
                onClick={() => closeAlert(alert.tab, alert.count)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-r-xl transition-colors hover:bg-[#ff0054]/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <FirstStepsCard
        profileId={profile.id}
        household={household}
        hasSpend={recentExpenses.length > 0}
        hasFamily={members.length > 1}
        onNavigateTab={onNavigateTab}
      />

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
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <p className="text-sm font-normal text-white/90">
                  {!hasBudget
                    ? "Family spending this month"
                    : remaining >= 0
                      ? "Money left this month"
                      : "Over your budget by"}
                </p>
                <p className="mt-1 text-3xl font-medium tracking-tight tabular-nums text-white sm:text-4xl">
                  {formatCurrency(
                    hasBudget ? Math.abs(remaining) : totalSharedSpent
                  )}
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

            {hasBudget ? (
              <>
                <p className="text-sm font-medium text-white">{budgetHint}</p>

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
                    <span>
                      {formatCurrency(totalSharedSpent)} spent (
                      {Math.round(spentPct)}%)
                    </span>
                    <span>{formatCurrency(budgetLimit)} monthly budget</span>
                  </div>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab("family")}
                className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-xl bg-white/20 px-4 text-sm font-medium text-white transition-colors hover:bg-white/30"
              >
                Set your monthly budget
                <ArrowUpRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:col-span-4 md:flex md:h-full md:flex-col md:justify-center md:gap-3 md:rounded-[22px] md:border md:border-[#E6EAF0] md:bg-[#FFFFFF] md:tint-purple md:p-5 md:shadow-[0_2px_12px_-2px_rgba(15,23,42,0.05)]">
          <Button
            type="button"
            size="lg"
            onClick={() => onNavigateTab("add")}
            className="w-full px-3"
          >
            <Plus className="h-5 w-5 shrink-0" />
            <span>Add Spend</span>
          </Button>
          <Button
            type="button"
            variant="green"
            size="lg"
            onClick={() => onNavigateTab("forecast")}
            className="w-full px-3"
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

      <NeedsAttentionCard items={attentionItems} />

      {/* Row 1: Cash, Bank & Emergency Savings */}
      <PurseBalanceCards
        household={household}
        onRefresh={onRefresh}
        rainyDaySlot={
          <RainyDayCard
            household={household}
            onRefresh={onRefresh}
          />
        }
      />

      {/* Row 2: Budgets & Upcoming Bills */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:gap-6">
        <button
          type="button"
          onClick={() => onNavigateTab("jars")}
          className="text-left"
        >
          <Card
            tint={warningJarsCount > 0 ? "red" : "green"}
            className="h-full transition-shadow hover:shadow-md"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              <div className="flex items-center justify-between sm:hidden">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${warningJarsCount > 0
                      ? "bg-[#ff0054]/10 text-[#ff0054]"
                      : "bg-[#008000]/10 text-[#008000]"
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
                  {jars.length} {jars.length === 1 ? "Budget" : "Budgets"}
                </p>
                <p
                  className={`mt-0.5 text-[11px] font-medium sm:mt-1 sm:text-xs ${warningJarsCount > 0 ? "text-[#ff0054]" : "text-[#008000]"
                    }`}
                >
                  {warningJarsCount > 0
                    ? `${warningJarsCount} almost full or over`
                    : "All okay"}
                </p>
              </div>
              <div
                className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:flex ${warningJarsCount > 0
                    ? "bg-[#ff0054]/10 text-[#ff0054]"
                    : "bg-[#008000]/10 text-[#008000]"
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
          <Card
            tint="orange"
            className="h-full transition-shadow hover:shadow-md"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              <div className="flex items-center justify-between sm:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff5400]/10 text-[#ff5400]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#919EAB]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#000000]">
                  Upcoming Bills
                </p>
                <p className="mt-1 text-xl font-medium tracking-tight text-[#000000] sm:mt-1.5 sm:text-2xl">
                  {pendingSuggestions.length}{" "}
                  {pendingSuggestions.length === 1 ? "Bill" : "Bills"}
                </p>
                <p
                  className={`mt-0.5 text-[11px] font-medium sm:mt-1 sm:text-xs ${overdueBillsCount > 0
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

      {/* Row 3: Recent Spends & Top Budgets */}
      <div className="grid flex-1 grid-cols-1 gap-6 md:grid-cols-12 md:items-stretch">
        {/* Left 8 Columns: Recent Family Activity */}
        <div className="flex flex-col gap-6 md:col-span-8">
          <RecentActivityCard
            profile={profile}
            members={members}
            jars={jars}
            monthExpenses={monthExpenses}
            onDeleteExpense={onDeleteExpense}
            onAddClick={() => onNavigateTab("add")}
            onViewReportsClick={() => onNavigateTab("reports")}
            className="flex-1"
          />
        </div>

        {/* Right 4 Columns: Fullest Budgets */}
        <div className="flex flex-col gap-6 md:col-span-4">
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
            <CardContent className="flex-1 space-y-2">
              {budgetsByFullness.slice(0, 4).map(({ jar, spent, limit, pct }) => {
                const isHigh = pct > 85;
                const theme = getCategoryTheme(jar.name);

                return (
                  <button
                    key={jar.id}
                    type="button"
                    onClick={() => onOpenBudget(jar.id)}
                    className="-mx-2 block min-h-[44px] w-[calc(100%+1rem)] space-y-1.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#F8F9FA]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span className="flex min-w-0 items-center gap-2 text-[#000000]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: isHigh ? "#ff0054" : theme.color,
                          }}
                        />
                        <span className="truncate">{jar.name}</span>
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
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
                  </button>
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

      {/* Row 4: Shortcuts to Bring Home, Helpers & Shopping List */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigateTab("market")}
          className="text-left"
        >
          <Card
            tint="orange"
            className="h-full transition-shadow hover:shadow-md"
          >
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
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${openMarketRequests.length > 0
                    ? "bg-[#390099] text-[#FFFFFF]"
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
          <Card
            tint="pink"
            className="h-full transition-shadow hover:shadow-md"
          >
            <CardContent className="flex h-full items-center justify-between gap-3 px-4 pb-3.5 pt-3.5 sm:px-6 sm:pb-5 sm:pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059] sm:h-11 sm:w-11">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#000000] sm:text-base">
                    Monthly Payments
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    Maid, milkman, newspaper &amp; more
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${unpaidVendorsCount > 0
                    ? "bg-[#ff0054] text-[#FFFFFF]"
                    : vendors.length > 0
                      ? "bg-[#008000]/10 text-[#008000]"
                      : "bg-[#390099]/10 text-[#390099]"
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
          <Card
            tint="orange"
            className="h-full transition-shadow hover:shadow-md"
          >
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
                    Everything the home needs, in one list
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

      {/* Zero-Typing Daily Check-In Quick Amount Modal */}
      <Dialog
        open={Boolean(checkInOption)}
        onOpenChange={(open) => !open && setCheckInOption(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Log: {checkInOption?.label}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveQuickCheckIn} className="mt-3 space-y-4">
            <div data-amounts="show" className="grid grid-cols-4 gap-2">
              {[50, 100, 200, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCheckInAmount(String(preset))}
                  className={`h-9 rounded-xl border text-xs font-medium sm:text-sm ${Number(checkInAmount) === preset
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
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
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${checkInPurse === "cash"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
              >
                <Banknote className="h-4 w-4" />
                Cash in Hand
              </button>
              <button
                type="button"
                onClick={() => setCheckInPurse("bank")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${checkInPurse === "bank"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
              >
                <Landmark className="h-4 w-4" />
                Bank & Online
              </button>
            </div>

            {checkInError && (
              <p
                role="alert"
                className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
              >
                {checkInError}
              </p>
            )}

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
        monthExpenses={monthExpenses}
        members={members}
      />
    </div>
  );
}
