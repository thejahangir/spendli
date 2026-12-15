"use client";

import { useState } from "react";
import { Pencil, Plus, Target } from "lucide-react";
import {
  DeleteGoalDialog,
  GoalFormDialog,
} from "@/components/budgets/goal-dialogs";
import {
  SavingsMoneyDialog,
  type MoneyWay,
} from "@/components/budgets/savings-money-dialog";
import { CategoryIcon } from "@/components/category-icon";
import { RainyDayCard } from "@/components/rainy-day-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { MoneyPlace } from "@/lib/budget-actions";
import { getCategoryTheme } from "@/lib/category-theme";
import { calculateSuggestedMonthlySave } from "@/lib/smart-saving-helpers";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import type { GoalJar, Household } from "@/types/database";

interface SavingsSectionProps {
  household: Household;
  goals: GoalJar[];
  onDeleteGoal: (goal: GoalJar, place: MoneyPlace) => void;
  onRefresh: () => Promise<void>;
}

export function SavingsSection({
  household,
  goals,
  onDeleteGoal,
  onRefresh,
}: SavingsSectionProps) {
  const [form, setForm] = useState<{ goal: GoalJar | null } | null>(null);
  const [deleting, setDeleting] = useState<GoalJar | null>(null);
  const [money, setMoney] = useState<{ goal: GoalJar; way: MoneyWay } | null>(
    null
  );

  return (
    <section aria-label="Savings" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium text-[#000000]">Savings</h2>
          <p className="text-sm font-normal text-[#000000]/75">
            Save little by little for school fees, festivals or a trip
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          onClick={() => setForm({ goal: null })}
        >
          <Plus className="h-4 w-4" />
          New Goal
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <RainyDayCard household={household} onRefresh={onRefresh} />

        {goals.map((goal) => {
          const target = Number(goal.target_amount || 0);
          const saved = Number(goal.saved_amount || 0);
          const percent = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
          const isComplete = target > 0 && saved >= target;
          const isPast = goal.target_date < getTodayIso();
          const monthly = calculateSuggestedMonthlySave(goal);
          const theme = getCategoryTheme(goal.title);
          return (
            <Card key={goal.id} className="bg-[#FFFFFF]">
              <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.bgClass} ${theme.textClass}`}
                  >
                    <CategoryIcon name={goal.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-medium text-[#000000]">
                      {goal.title}
                    </h3>
                    <p className="text-xs text-[#000000]/75">
                      {isComplete
                        ? "You have saved it all!"
                        : isPast
                          ? "The date has passed. Pick a new one."
                          : `${formatCurrency(monthly)} a month, by ${formatShortDate(goal.target_date)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Edit ${goal.title}`}
                    onClick={() => setForm({ goal })}
                    className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/75 hover:bg-[#F4F6F8]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                <Progress
                  value={percent}
                  className="h-2"
                  indicatorColor={isComplete ? "#008000" : theme.color}
                />

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <p className="text-lg font-medium tabular-nums text-[#000000]">
                    {formatCurrency(saved)}{" "}
                    <span className="text-xs font-normal text-[#000000]/75">
                      of {formatCurrency(target)}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    {saved > 0 && (
                      <button
                        type="button"
                        aria-label={`Use money from ${goal.title}`}
                        onClick={() => setMoney({ goal, way: "use" })}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] hover:bg-[#F8F9FA]"
                      >
                        Use
                      </button>
                    )}
                    {!isComplete && (
                      <button
                        type="button"
                        aria-label={`Add money to ${goal.title}`}
                        onClick={() => setMoney({ goal, way: "add" })}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#390099] px-3.5 text-xs font-medium text-[#FFFFFF] hover:bg-[#2a0073]"
                      >
                        <Plus className="h-4 w-4" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {goals.length === 0 && (
          <button
            type="button"
            onClick={() => setForm({ goal: null })}
            className="flex min-h-[120px] items-center gap-3 rounded-2xl border border-dashed border-[#D1D5DB] px-4 text-left sm:px-6"
          >
            <Target className="h-6 w-6 shrink-0 text-[#390099]" />
            <span>
              <span className="block text-sm font-medium text-[#390099]">
                Make your first goal
              </span>
              <span className="block text-xs text-[#000000]/75">
                Spendli tells you how much to save each month
              </span>
            </span>
          </button>
        )}
      </div>

      {form && (
        <GoalFormDialog
          householdId={household.id}
          goal={form.goal}
          onClose={() => setForm(null)}
          onDelete={(goal) => {
            setForm(null);
            setDeleting(goal);
          }}
          onRefresh={onRefresh}
        />
      )}
      {deleting && (
        <DeleteGoalDialog
          goal={deleting}
          onClose={() => setDeleting(null)}
          onConfirm={(place) => {
            onDeleteGoal(deleting, place);
            setDeleting(null);
          }}
        />
      )}
      {money && (
        <SavingsMoneyDialog
          household={household}
          // The newest version, so a retry starts from the right amount
          goal={goals.find((g) => g.id === money.goal.id) ?? money.goal}
          startWith={money.way}
          suggested={calculateSuggestedMonthlySave(money.goal) || undefined}
          onClose={() => setMoney(null)}
          onRefresh={onRefresh}
        />
      )}
    </section>
  );
}
