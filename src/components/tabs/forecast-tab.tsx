"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  Landmark,
  RefreshCw,
  SkipForward,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type {
  AISuggestion,
  BudgetJar,
  Expense,
  Household,
  PaymentMethod,
  Profile,
  RecurringSubscription,
} from "@/types/database";
import {
  computePriceTrendInsights,
  deductPurseForExpense,
} from "@/lib/household-actions";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { AskSpendliCard } from "@/components/ask-spendli-card";
import { UpcomingSubscriptionsCard } from "@/components/upcoming-subscriptions-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ForecastTabProps {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  allExpenses: Expense[];
  suggestions: AISuggestion[];
  subscriptions?: RecurringSubscription[];
  monthLabel: string;
  onRefresh: () => Promise<void>;
}

export function ForecastTab({
  profile,
  household,
  jars,
  allExpenses,
  suggestions,
  subscriptions = [],
  monthLabel,
  onRefresh,
}: ForecastTabProps) {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payingItem, setPayingItem] = useState<AISuggestion | null>(null);
  const [paidAmount, setPaidAmount] = useState("");
  const [paidJarId, setPaidJarId] = useState("");
  const [paidPurse, setPaidPurse] = useState<PaymentMethod>("bank");
  const [savingPaid, setSavingPaid] = useState(false);

  const todayIso = getTodayIso();
  const jarMap = new Map(jars.map((j) => [j.id, j]));
  const trendInsights = computePriceTrendInsights(allExpenses);

  const pendingItems = suggestions.filter((s) => s.status === "pending");
  const completedItems = suggestions.filter((s) => s.status !== "pending");
  const totalExpectedPending = pendingItems.reduce(
    (sum, s) => sum + Number(s.predicted_amount || 0),
    0
  );

  async function handleGenerateChecklist() {
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/predict-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdId: household.id,
          monthLabel,
          recentExpenses: allExpenses.map((e) => ({
            amount: e.amount,
            category: e.category,
            note: e.note,
            expense_date: e.expense_date,
            is_recurring: e.is_recurring,
            jar_id: e.jar_id,
          })),
          jars: jars.map((j) => ({ id: j.id, name: j.name })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create AI checklist.");
        return;
      }

      const supabase = createClient();
      await supabase
        .from("ai_suggestions")
        .delete()
        .eq("household_id", household.id)
        .eq("status", "pending");

      const toInsert = (
        data.suggestions as Array<{
          title: string;
          predicted_amount: number;
          category: string;
          jar_id: string | null;
          expected_date: string;
        }>
      ).map((item) => ({
        household_id: household.id,
        jar_id: item.jar_id || null,
        title: item.title,
        predicted_amount: item.predicted_amount,
        category: item.category,
        expected_date: item.expected_date,
        status: "pending",
      }));

      if (toInsert.length > 0) {
        const { error: insertErr } = await supabase
          .from("ai_suggestions")
          .insert(toInsert);
        if (insertErr) {
          setError(insertErr.message);
          return;
        }
      }

      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load predictions."
      );
    } finally {
      setGenerating(false);
    }
  }

  function openMarkPaidModal(item: AISuggestion) {
    setPayingItem(item);
    setPaidAmount(String(Math.round(Number(item.predicted_amount || 0))));
    setPaidJarId(item.jar_id || jars[0]?.id || "");
    setPaidPurse("bank");
  }

  async function handleConfirmPaid(e: React.FormEvent) {
    e.preventDefault();
    if (!payingItem) return;

    const finalAmount = Number(paidAmount);
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) return;

    setSavingPaid(true);
    try {
      const supabase = createClient();
      const { error: expErr } = await supabase.from("expenses").insert({
        household_id: household.id,
        jar_id: paidJarId || null,
        user_id: profile.id,
        amount: finalAmount,
        category: payingItem.category,
        note: payingItem.title,
        expense_date: todayIso,
        is_recurring: true,
        is_private: false,
        payment_method: paidPurse,
      });

      if (expErr) {
        setError(expErr.message);
        return;
      }

      await deductPurseForExpense(household, finalAmount, paidPurse);
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(
          profile.full_name,
          finalAmount,
          payingItem.category,
          payingItem.title
        ),
      });

      await supabase
        .from("ai_suggestions")
        .update({ status: "paid" })
        .eq("id", payingItem.id);

      setPayingItem(null);
      await onRefresh();
    } finally {
      setSavingPaid(false);
    }
  }

  async function handleSkip(id: string) {
    const supabase = createClient();
    await supabase
      .from("ai_suggestions")
      .update({ status: "dismissed" })
      .eq("id", id);
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Upcoming Bills</h2>
        <p className="text-sm font-normal text-[#000000]">
          Bills expected for {monthLabel} based on your home routine
        </p>
      </div>

      {/* Price-Trend Insight Banner */}
      {trendInsights.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {trendInsights.map((insight) => {
            const isPositive = insight.tone === "positive";
            const isWarning = insight.tone === "warning";
            return (
              <div
                key={insight.id}
                className="flex items-center gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] px-4 py-3.5 shadow-[0_0_2px_0_rgba(145,158,171,0.18),0_10px_20px_-4px_rgba(145,158,171,0.10)]"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isPositive
                      ? "bg-[#008000]/10 text-[#008000]"
                      : isWarning
                      ? "bg-[#c00c0c]/10 text-[#c00c0c]"
                      : "bg-[#1e96fc]/10 text-[#1e96fc]"
                  }`}
                >
                  {isPositive ? (
                    <TrendingDown className="h-5 w-5" />
                  ) : isWarning ? (
                    <TrendingUp className="h-5 w-5" />
                  ) : (
                    <Sparkles className="h-5 w-5" />
                  )}
                </div>
                <p className="text-sm font-medium text-[#000000]">
                  {insight.message}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Summary Banner Card (Sleek single-row KPI + Refresh on mobile, full banner on desktop) */}
      <Card>
        <CardContent className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
          {/* Mobile (< sm) Compact World-Class Summary Row */}
          <div className="flex items-center justify-between gap-3 sm:hidden">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#008000]">
                  <Sparkles className="h-3 w-3" />
                  Pending ({pendingItems.length})
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-medium tracking-tight tabular-nums text-[#000000]">
                ~{formatCurrency(totalExpectedPending)}
              </p>
              <p className="mt-0.5 text-[11px] font-normal text-[#000000]/70">
                Expected for {monthLabel}
              </p>
            </div>

            <button
              type="button"
              onClick={handleGenerateChecklist}
              disabled={generating}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#008000] px-4 text-xs font-medium text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#006b00] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${generating ? "animate-spin" : ""}`}
              />
              {generating
                ? "Checking..."
                : pendingItems.length > 0
                ? "Refresh"
                : "Find Bills"}
            </button>
          </div>

          {/* Desktop / Tablet (sm+) Full Banner */}
          <div className="hidden flex-col justify-between gap-4 sm:flex md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#008000] px-3 py-1 text-xs font-medium text-[#FFFFFF]">
                <Sparkles className="h-3.5 w-3.5" />
                Upcoming Bills
              </span>
              <h2 className="mt-2.5 text-xl font-medium text-[#000000]">
                {monthLabel} Checklist
              </h2>
              <p className="mt-0.5 text-sm font-normal text-[#000000]">
                Expected bills based on your family&rsquo;s monthly routine
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="rounded-xl border border-[#919EAB]/20 bg-[#F8F9FA] px-4 py-2.5 text-left sm:text-right">
                <p className="text-xs font-normal text-[#000000]">
                  Pending ({pendingItems.length})
                </p>
                <p className="text-xl font-medium tabular-nums text-[#000000]">
                  ~{formatCurrency(totalExpectedPending)}
                </p>
              </div>

              <Button
                type="button"
                variant="green"
                size="lg"
                onClick={handleGenerateChecklist}
                disabled={generating}
              >
                <RefreshCw
                  className={`h-4 w-4 ${generating ? "animate-spin" : ""}`}
                />
                {generating
                  ? "Checking bills..."
                  : pendingItems.length > 0
                  ? "Refresh Checklist"
                  : "Find Bills"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-[#c00c0c]/40 bg-[#c00c0c]/5 p-3 text-sm font-medium text-[#c00c0c]">
          {error}
        </div>
      )}

      {/* Fluid Checklist Grid */}
      {pendingItems.length === 0 ? (
        <Card className="border-dashed border-[#008000]/35">
          <CardContent className="py-12 text-center">
            <Sparkles className="mx-auto mb-2 h-7 w-7 text-[#008000]" />
            <p className="text-base font-medium text-[#000000]">
              No pending bills on your checklist
            </p>
            <p className="mt-1 text-sm font-normal text-[#000000]">
              Tap &ldquo;Find Bills&rdquo; above to see upcoming bills like Milk,
              Electricity, and Maid.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {pendingItems.map((item) => {
            const isDue = item.expected_date <= todayIso;
            const jar = item.jar_id ? jarMap.get(item.jar_id) : null;

            return (
              <Card
                key={item.id}
                className="overflow-hidden border-[#DFE3E8] transition-shadow hover:shadow-md"
              >
                <CardContent className="flex h-full flex-col justify-between gap-4 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                  <div className="space-y-2.5">
                    {/* Top Status & Date Row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#008000]">
                          Monthly Bill
                        </span>
                        {isDue && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#c00c0c]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#c00c0c]">
                            <AlertTriangle className="h-3 w-3" />
                            Due Now
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-normal text-[#000000]/65">
                        {formatShortDate(item.expected_date)}
                      </span>
                    </div>

                    {/* Title + Budget vs Prominent Approx Amount */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-medium leading-snug text-[#000000]">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 truncate text-xs font-normal text-[#000000]/70">
                          {jar?.name || item.category}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-xl font-medium tracking-tight tabular-nums text-[#000000] sm:text-lg">
                          ~{formatCurrency(Number(item.predicted_amount))}
                        </p>
                        <p className="text-[11px] font-normal text-[#000000]/60">
                          Approx.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Balanced Action Footer */}
                  <div className="grid grid-cols-12 gap-2.5 border-t border-dashed border-[#919EAB]/25 pt-3 sm:flex sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => handleSkip(item.id)}
                      className="col-span-5 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 text-xs font-medium text-[#000000] transition-colors hover:bg-[#FFFFFF] sm:h-10 sm:border-0 sm:bg-transparent sm:hover:bg-[#F8F9FA]"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Skip
                    </button>
                    <button
                      type="button"
                      onClick={() => openMarkPaidModal(item)}
                      className="col-span-7 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1e96fc] px-4 text-sm font-medium text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#1784e0]"
                    >
                      <Check className="h-4 w-4" />
                      Mark Paid
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Completed / Skipped History */}
      {completedItems.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-base font-medium text-[#000000]">
            Handled This Month
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {completedItems.slice(0, 9).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-2xl border border-[#919EAB]/20 bg-[#FFFFFF] px-4 py-3.5 text-sm shadow-sm"
              >
                <span className="font-medium text-[#000000]">{item.title}</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    item.status === "paid"
                      ? "bg-[#008000]/10 text-[#008000]"
                      : "bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  {item.status === "paid" ? "Paid" : "Skipped"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Silent Subscription & Repeat Charge Detector */}
      <UpcomingSubscriptionsCard
        subscriptions={subscriptions}
        onRefresh={onRefresh}
        variant="full"
      />

      {/* Plain-English "Ask Spendli" Spending Chat */}
      <AskSpendliCard jars={jars} />

      {/* Mark Paid Confirmation Dialog */}
      <Dialog
        open={Boolean(payingItem)}
        onOpenChange={(open) => !open && setPayingItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Paid Bill</DialogTitle>
          </DialogHeader>
          {payingItem && (
            <form onSubmit={handleConfirmPaid} className="mt-3 space-y-4">
              <p className="text-base font-medium text-[#000000]">
                {payingItem.title}
              </p>

              <div className="space-y-1.5">
                <Label htmlFor="finalPaidAmount">Final Amount Paid (₹)</Label>
                <Input
                  id="finalPaidAmount"
                  type="number"
                  inputMode="decimal"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="text-2xl font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaidPurse("cash")}
                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-medium ${
                    paidPurse === "cash"
                      ? "border-[#008000] bg-[#008000] text-[#FFFFFF]"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaidPurse("bank")}
                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-medium ${
                    paidPurse === "bank"
                      ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF]"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Landmark className="h-4 w-4" />
                  Bank / UPI
                </button>
              </div>

              {jars.length > 0 && (
                <div className="space-y-2">
                  <Label>Budget Jar</Label>
                  <div className="flex flex-wrap gap-2">
                    {jars.map((jar) => (
                      <button
                        key={jar.id}
                        type="button"
                        onClick={() => setPaidJarId(jar.id)}
                        className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-medium ${
                          paidJarId === jar.id
                            ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF]"
                            : "border-[#919EAB]/20 bg-[#F8F9FA] text-[#000000]"
                        }`}
                      >
                        {jar.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Button
                type="submit"
                variant="green"
                size="lg"
                className="w-full"
                disabled={savingPaid}
              >
                {savingPaid ? "Logging expense..." : "Save Paid Expense"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
