"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Landmark,
  Lock,
  Plus,
  Share2,
  X,
} from "lucide-react";
import type {
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  MarketRequest,
  PantryCycle,
  PaymentMethod,
  Profile,
  ShoppingItem,
  UdhaarPerson,
  Vendor,
} from "@/types/database";
import { getCheckInOptions, type CheckInOption } from "@/lib/check-in-options";
import {
  checkInternet,
  newSpendIds,
  NoInternetError,
  saveSpend,
  type NewSpend,
} from "@/lib/save-spend";
import { isUdhaarLate, lateText, sortUdhaar } from "@/lib/udhaar";
import { keepSpend } from "@/lib/waiting-spends";
import { getCategoryTheme } from "@/lib/category-theme";
import { getUpcomingRefillItems } from "@/lib/smart-saving-helpers";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { AskNote } from "@/components/big-spends/ask-note";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import { FirstStepsCard } from "@/components/first-steps-card";
import { MonthEndCelebrationCard } from "@/components/month-end-celebration-card";
import { HideAmountsButton } from "@/components/hide-amounts-button";
import { HomeShortcuts } from "@/components/home-shortcuts";
import {
  NeedsAttentionCard,
  WarningNote,
} from "@/components/needs-attention-card";
import { PantryRefillItem } from "@/components/pantry-refill-item";
import { PurseBalanceCards } from "@/components/purse-balance-cards";
import { RainyDayCard } from "@/components/rainy-day-card";
import { RecentActivityCard } from "@/components/recent-activity-card";
import { SummaryShareModal } from "@/components/summary-share-modal";
import { BillMatchNote, BillReminder } from "@/components/bills/bill-notes";
import {
  dueText,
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
import { AmountInput } from "@/components/budgets/parts";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

export type AppTabId =
  | "home"
  | "add"
  | "forecast"
  | "jars"
  | "vendors"
  | "udhaar"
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
  vendors: Vendor[];
  udhaar: UdhaarPerson[];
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
  vendors,
  udhaar,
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
    if (!Number.isFinite(amt) || amt <= 0) {
      setCheckInError("Please enter how much it was.");
      return;
    }

    const { label, category, item, jarId } = checkInOption;
    const spend: NewSpend = {
      ...newSpendIds(),
      household_id: household.id,
      user_id: profile.id,
      who: profile.full_name,
      amount: amt,
      category,
      note: item || `Evening check-in (${label})`,
      jar_id: jarId || null,
      expense_date: todayIso,
      payment_method: checkInPurse,
      is_private: false,
      is_recurring: false,
      receipt_url: null,
      unit: "",
    };

    setSavingCheckIn(true);
    setCheckInError(null);
    try {
      checkInternet();
      await saveSpend(spend, household);
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(
          profile.full_name,
          amt,
          category,
          spend.note,
          spend.id
        ),
      });
    } catch (problem) {
      // Without internet it waits on this phone
      const isKept =
        problem instanceof NoInternetError &&
        (await keepSpend(spend, null)).isKept;
      if (!isKept) {
        setCheckInError(
          "Could not save this spend. Please check your internet and try again."
        );
        setSavingCheckIn(false);
        return;
      }
    }

    // Saved: close now so a slow refresh can never lead to a second entry
    dismissCheckInToday();
    setCheckInOption(null);
    try {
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
  const unpaidVendorsCount = vendors.filter((v) => v.status === "unpaid").length;
  const toBuyCount = shoppingList.filter((s) => !s.is_checked).length;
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

  // Late bills have their own red note below
  const lateBills = billViews.filter(
    (v) => v.days < 0 && !matchedBills.has(v.bill.id)
  );
  const fullBudgets = budgetsByFullness.filter((b) => b.pct > 85);
  const fullest = fullBudgets[0];
  const lateUdhaar = sortUdhaar(udhaar.filter(isUdhaarLate));

  const askNotes = (asks: typeof openAsks) =>
    asks.map((ask) => ({
      key: `ask-${ask.id}`,
      node: <AskNote ask={ask} />,
    }));

  // The first one is the one thing to do now
  const attentionItems = [
    ...(lateBills.length > (closedAlerts.forecast ?? 0)
      ? [
          {
            key: "late-bills",
            node: (
              <WarningNote
                text={
                  lateBills.length === 1
                    ? `${lateBills[0].bill.name} is ${dueText(lateBills[0].bill.due_date)}`
                    : `${lateBills.length} bills are late`
                }
                onOpen={() =>
                  lateBills.length === 1
                    ? onOpenBill(lateBills[0].bill.id)
                    : onNavigateTab("forecast")
                }
                onClose={() => closeAlert("forecast", lateBills.length)}
              />
            ),
          },
        ]
      : []),
    ...askNotes(openAsks.filter((ask) => ask.asked_by !== profile.id)),
    ...remindedBills.map((view) => ({
      key: `bill-${view.bill.id}`,
      node: <BillReminder view={view} onOpen={() => onOpenBill(view.bill.id)} />,
    })),
    ...billMatches.map((match) => ({
      key: `match-${matchId(match)}`,
      node: (
        <BillMatchNote match={match} onNo={onNotThisBill} onRefresh={onRefresh} />
      ),
    })),
    ...(showCheckIn ? [{ key: "check-in", node: renderCheckIn() }] : []),
    ...askNotes(openAsks.filter((ask) => ask.asked_by === profile.id)),
    ...(fullBudgets.length > (closedAlerts.jars ?? 0)
      ? [
          {
            key: "full-budgets",
            node: (
              <WarningNote
                text={
                  fullBudgets.length === 1
                    ? `Your ${fullest.jar.name} budget is ${
                        fullest.spent > fullest.limit
                          ? "over"
                          : fullest.spent === fullest.limit
                            ? "used up"
                            : "almost used up"
                      }`
                    : `${fullBudgets.length} budgets are almost used up or over`
                }
                onOpen={() =>
                  fullBudgets.length === 1
                    ? onOpenBudget(fullest.jar.id)
                    : onNavigateTab("jars")
                }
                onClose={() => closeAlert("jars", fullBudgets.length)}
              />
            ),
          },
        ]
      : []),
    ...(lateUdhaar.length > (closedAlerts.udhaar ?? 0)
      ? [
          {
            key: "late-udhaar",
            node: (
              <WarningNote
                text={
                  lateUdhaar.length === 1
                    ? lateText(lateUdhaar[0])
                    : `${lateUdhaar.length} udhaar are past their date`
                }
                onOpen={() => onNavigateTab("udhaar")}
                onClose={() => closeAlert("udhaar", lateUdhaar.length)}
              />
            ),
          },
        ]
      : []),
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
      <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch md:gap-x-6">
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
                <div className="mt-1 flex items-center gap-1">
                  <p className="text-3xl font-medium tracking-tight tabular-nums text-white sm:text-4xl">
                    {formatCurrency(
                      hasBudget ? Math.abs(remaining) : totalSharedSpent
                    )}
                  </p>
                  <HideAmountsButton />
                </div>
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

        {/* On phones this comes right below the overview, on wide screens below
            both. It brings its own space above, so nothing jumps when it goes. */}
        <div className="md:order-last md:col-span-12">
          <NeedsAttentionCard
            items={attentionItems}
            showNothing={recentExpenses.length > 0}
          />
        </div>

        <div className="mt-3 flex flex-col gap-2.5 md:col-span-4 md:mt-0 md:h-full md:justify-center md:gap-3 md:rounded-[22px] md:border md:border-[#E6EAF0] md:bg-[#FFFFFF] dark:md:!border-white/10 dark:md:!bg-[#1e293b] md:tint-purple md:p-4 xl:p-5 md:shadow-[0_2px_12px_-2px_rgba(15,23,42,0.05)]">
          <Button
            type="button"
            size="lg"
            onClick={() => onNavigateTab("add")}
            className="w-full px-3"
          >
            <Plus className="h-5 w-5 shrink-0" />
            <span>Add Spend</span>
          </Button>
          <HomeShortcuts
            toBuy={toBuyCount}
            bills={billViews}
            unpaid={vendors.length > 0 ? unpaidVendorsCount : null}
            onOpen={onNavigateTab}
          />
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

      {/* Cash, bank and emergency money */}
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

      {/* Recent Spends & Top Budgets */}
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        {/* Left 8 Columns: Recent Family Activity */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          <RecentActivityCard
            profile={profile}
            members={members}
            jars={jars}
            monthExpenses={monthExpenses}
            onDeleteExpense={onDeleteExpense}
            onAddClick={() => onNavigateTab("add")}
            onSeeAll={() => onNavigateTab("reports")}
            className="flex-1"
          />
        </div>

        {/* Right 4 Columns: Fullest Budgets */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          <Card className="flex flex-1 flex-col">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle>Monthly Budgets</CardTitle>
              <button
                type="button"
                onClick={() => onNavigateTab("jars")}
                className="-my-2 -mr-2 min-h-[44px] px-2 text-sm font-medium text-[#390099]"
              >
                {jars.length > 0 ? `See all ${jars.length}` : "Add a budget"}
              </button>
            </CardHeader>
            <CardContent className="flex-1 space-y-2">
              {budgetsByFullness.slice(0, 3).map(({ jar, spent, limit, pct }) => {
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
              <Label htmlFor="checkInAmt">Amount</Label>
              <AmountInput
                id="checkInAmt"
                value={checkInAmount}
                onChange={(next) => {
                  setCheckInAmount(next);
                  setCheckInError(null);
                }}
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
