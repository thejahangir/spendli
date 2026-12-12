"use client";

import { useEffect, useState } from "react";
import { PartyPopper, PiggyBank, Utensils } from "lucide-react";
import type { GoalJar, Household } from "@/types/database";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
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

  // Outside last 3 days, render a compact trigger button unless already opened
  if (!isLastThreeDays && !manualOpen) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#008000]/35 bg-[#FFFFFF] px-4 text-xs font-medium text-[#008000] transition-colors hover:bg-[#008000]/10"
        >
          <PartyPopper className="h-4 w-4" />
          Close Month &amp; Celebrate ({formatCurrency(leftover)} saved)
        </button>
      </div>
    );
  }

  return (
    <Card className="border-[#008000]/40 bg-[#FFFFFF]">
      <CardContent className="space-y-4 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#008000] text-[#FFFFFF]">
              <PartyPopper className="h-5 w-5" />
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#008000]">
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
              className="text-xs font-medium text-[#000000]/70 hover:underline"
            >
              Hide
            </button>
          )}
        </div>

        {completedThisMonth ? (
          <div className="rounded-xl border border-[#008000]/30 bg-[#008000]/10 p-3.5 text-sm font-medium text-[#008000]">
            Savings moved to Emergency Savings and Family Treat / Dinner Out!
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#000000]">
              <span>Split your {formatCurrency(leftover)} reward</span>
              <span>
                {rainyPct}% / {100 - rainyPct}%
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
              className="h-2 w-full cursor-pointer accent-[#008000]"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#008000]">
                  <PiggyBank className="h-3.5 w-3.5" />
                  Emergency Savings ({rainyPct}%)
                </p>
                <p className="mt-1 text-base font-medium tabular-nums text-[#000000]">
                  {formatCurrency(rainyShare)}
                </p>
              </div>
              <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#1e96fc]">
                  <Utensils className="h-3.5 w-3.5" />
                  Family Treat ({100 - rainyPct}%)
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
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#008000] px-4 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#006b00] disabled:opacity-50"
            >
              <PartyPopper className="h-4 w-4" />
              {saving ? "Splitting Savings..." : "Split Savings & Celebrate"}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
