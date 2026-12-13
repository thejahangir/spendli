"use client";

import { useEffect, useState } from "react";
import { ChevronRight, PartyPopper, PiggyBank, Utensils, X } from "lucide-react";
import type { GoalJar, Household } from "@/types/database";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";
import { cn, formatCurrency } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

interface MonthEndCelebrationCardProps {
  household: Household;
  goalJars: GoalJar[];
  totalSharedSpent: number;
  monthLabel: string;
  onRefresh: () => Promise<void>;
}

export function MonthEndCelebrationCard({
  household,
  goalJars,
  totalSharedSpent,
  monthLabel,
  onRefresh,
}: MonthEndCelebrationCardProps) {
  const budgetLimit = Number(household.monthly_budget_limit || 0);
  const leftover = budgetLimit - totalSharedSpent;

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const isLastThreeDays = now.getDate() >= daysInMonth - 2;
  const currentMonthKey = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;

  const [manualOpen, setManualOpen] = useState(false);
  const [rainyPct, setRainyPct] = useState(70);
  const [saving, setSaving] = useState(false);
  const [completedThisMonth, setCompletedThisMonth] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done = window.localStorage.getItem(
      `spendli_rollover_${household.id}_${currentMonthKey}`
    );
    setCompletedThisMonth(done === "1");
  }, [currentMonthKey, household.id]);

  if (budgetLimit <= 0 || leftover <= 0) return null;

  const rainyShare = Math.round((leftover * rainyPct) / 100);
  const treatShare = Math.max(0, leftover - rainyShare);

  async function handleSplitSavings() {
    setSaving(true);
    try {
      const supabase = createClient();

      if (rainyShare > 0) {
        await adjustHouseholdBalances(household, { savingsDelta: rainyShare });
      }

      if (treatShare > 0) {
        const existingTreat = goalJars.find((g) => g.is_family_treat_jar);
        if (existingTreat) {
          await supabase
            .from("goal_jars")
            .update({
              saved_amount: Number(existingTreat.saved_amount || 0) + treatShare,
              target_amount: Math.max(
                Number(existingTreat.target_amount || 0),
                Number(existingTreat.saved_amount || 0) + treatShare
              ),
            })
            .eq("id", existingTreat.id);
        } else {
          const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 15);
          await supabase.from("goal_jars").insert({
            household_id: household.id,
            title: "Family Treat / Dinner Out",
            icon: "utensils",
            target_amount: Math.max(2000, treatShare),
            saved_amount: treatShare,
            target_date: nextMonth.toISOString().slice(0, 10),
            is_family_treat_jar: true,
          });
        }
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `spendli_rollover_${household.id}_${currentMonthKey}`,
          "1"
        );
      }
      setCompletedThisMonth(true);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  const expanded = isLastThreeDays || manualOpen;
  const panelMotion =
    "grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

  if (!expanded && completedThisMonth) {
    return (
      <div className="flex items-center gap-3 rounded-[22px] border border-[#9e0059]/25 bg-[#9e0059]/10 px-3.5 py-3 md:justify-end md:border-0 md:bg-transparent md:px-0 md:py-0">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#9e0059] text-[#FFFFFF] md:hidden">
          <PartyPopper className="h-4 w-4" />
        </span>
        <p className="min-w-0 flex-1 text-sm font-medium text-[#9e0059] md:flex-none">
          {monthLabel} is closed. {formatCurrency(leftover)} moved into savings.
        </p>
      </div>
    );
  }

  const splitBody = completedThisMonth ? (
    <div className="rounded-xl border border-[#9e0059]/30 bg-[#9e0059]/10 p-3.5 text-sm font-medium text-[#9e0059]">
      Savings moved to Emergency Savings and Family Treat / Dinner Out!
    </div>
  ) : (
    <div className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 sm:p-4">
      <div className="flex flex-col gap-1 text-xs font-medium text-[#000000] sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <span>Drag to choose the split</span>
        <span className="tabular-nums text-[#9e0059]">
          {rainyPct}% savings · {100 - rainyPct}% treat
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={rainyPct}
        onChange={(e) => setRainyPct(Number(e.target.value))}
        aria-label="Savings split slider"
        className="h-2 w-full cursor-pointer accent-[#9e0059]"
      />

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#9e0059]/10 text-[#9e0059]">
            <PiggyBank className="h-4 w-4" />
          </div>
          <p className="mt-2 text-[11px] font-medium leading-tight text-[#9e0059]">
            Emergency savings
          </p>
          <p className="mt-1 text-base font-medium tabular-nums text-[#000000]">
            {formatCurrency(rainyShare)}
          </p>
        </div>
        <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#390099]/10 text-[#390099]">
            <Utensils className="h-4 w-4" />
          </div>
          <p className="mt-2 text-[11px] font-medium leading-tight text-[#390099]">
            Family treat
          </p>
          <p className="mt-1 text-base font-medium tabular-nums text-[#000000]">
            {formatCurrency(treatShare)}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={handleSplitSavings}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#9e0059] px-4 text-sm font-medium text-[#FFFFFF] shadow-[0_8px_16px_-8px_rgba(158,0,89,0.8)] transition-colors hover:bg-[#390099] disabled:opacity-50"
      >
        <PartyPopper className="h-4 w-4" />
        {saving ? "Splitting savings..." : "Split and celebrate"}
      </button>
    </div>
  );

  function toggleExpanded() {
    if (isLastThreeDays) return;
    setManualOpen((open) => !open);
  }

  return (
    <>
      <div className="overflow-hidden rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] shadow-[0_8px_24px_-12px_rgba(158,0,89,0.45)] md:hidden">
        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={expanded}
          className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff5400] to-[#9e0059] text-[#FFFFFF] shadow-[0_8px_16px_-6px_rgba(158,0,89,0.65)]">
            <PartyPopper className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium text-[#9e0059]">
              {monthLabel} reward
            </span>
            <span className="mt-0.5 block text-[15px] font-medium leading-tight tabular-nums text-[#000000]">
              {formatCurrency(leftover)} still unspent
            </span>
            <span className="mt-0.5 block text-xs font-normal leading-snug text-[#000000]/65">
              Close the month and split it into savings
            </span>
          </span>
          {!isLastThreeDays && (
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#9e0059] text-[#FFFFFF]"
            >
              <ChevronRight
                className={cn(
                  "h-4 w-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  expanded && "rotate-90"
                )}
              />
            </span>
          )}
        </button>

        <div className={cn(panelMotion, expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
          <div
            className={cn(
              "min-h-0 overflow-hidden transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              expanded ? "opacity-100" : "pointer-events-none opacity-0"
            )}
            inert={!expanded}
          >
            <div className="space-y-3 px-3.5 pb-3.5">
              <p className="text-sm font-normal leading-snug text-[#000000]/70">
                Still unspent this month. Move it into emergency savings and a family treat.
              </p>
              {splitBody}
            </div>
          </div>
        </div>
      </div>

      <div className="hidden md:block">
        <div className={cn(panelMotion, expanded ? "grid-rows-[0fr]" : "grid-rows-[1fr]")}>
          <div
            className={cn(
              "min-h-0 overflow-hidden transition-opacity duration-300 motion-reduce:transition-none",
              expanded ? "pointer-events-none opacity-0" : "opacity-100"
            )}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#9e0059]/35 bg-[#FFFFFF] px-4 text-xs font-medium text-[#9e0059] transition-colors hover:bg-[#9e0059]/10"
              >
                <PartyPopper className="h-4 w-4" />
                Close Month &amp; Celebrate ({formatCurrency(leftover)} saved)
              </button>
            </div>
          </div>
        </div>

        <div className={cn(panelMotion, expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
          <div
            className={cn(
              "min-h-0 overflow-hidden transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              expanded ? "opacity-100" : "pointer-events-none opacity-0"
            )}
            inert={!expanded}
          >
            <Card className="border-[#9e0059]/30 bg-[#FFFFFF]">
              <CardContent className="space-y-4 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#9e0059] text-[#FFFFFF]">
                      <PartyPopper className="h-5 w-5" />
                    </div>
                    <div>
                      <span className="inline-flex items-center rounded-full bg-[#9e0059]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#9e0059]">
                        {monthLabel} Savings Reward
                      </span>
                      <h3 className="mt-1 text-base font-medium text-[#000000] sm:text-lg">
                        Amazing! Your family saved {formatCurrency(leftover)} this month!
                      </h3>
                    </div>
                  </div>

                  {!isLastThreeDays && (
                    <button
                      type="button"
                      onClick={() => setManualOpen(false)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#000000]/70 hover:bg-[#F8F9FA]"
                      aria-label="Hide month close"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {splitBody}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
