"use client";

import { AmountInput } from "@/components/budgets/parts";
import {
  SaveProblem,
  SaveStatus,
  useAutoSave,
} from "@/components/family/auto-save";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveHome } from "@/lib/family-actions";
import { addMonths, currentMonth, sumOf } from "@/lib/past-months";
import { usePastSpends } from "@/lib/use-past-spends";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar, Household } from "@/types/database";

interface HomeSettingsProps {
  household: Household;
  jars: BudgetJar[];
  version: unknown;
  onRefresh: () => Promise<void>;
}

/** The name and the budget are saved on their own, so one never changes the other. */
export function HomeSettings(props: HomeSettingsProps) {
  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-3">
        <CardTitle>Family home</CardTitle>
        <p className="text-xs text-[#000000]/75">
          What you change here is saved by itself
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <NameForm {...props} />
        <BudgetForm {...props} />
      </CardContent>
    </Card>
  );
}

function NameForm({ household, onRefresh }: HomeSettingsProps) {
  const field = useAutoSave({
    current: household.name,
    check: (text) => (text ? null : "Please enter a name."),
    work: (text) => saveHome(household, "name", text),
    onRefresh,
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="home-name">Family name</Label>
        <SaveStatus status={field.status} />
      </div>
      <fieldset disabled={field.saving} {...field.around}>
        <Input
          id="home-name"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={60}
          value={field.value}
          onChange={(e) => field.change(e.target.value)}
        />
      </fieldset>
      <SaveProblem error={field.error} retry={field.retry} />
    </div>
  );
}

function BudgetForm({
  household,
  jars,
  version,
  onRefresh,
}: HomeSettingsProps) {
  const current = Number(household.monthly_budget_limit || 0);
  const field = useAutoSave({
    current: current ? String(current) : "",
    check: (text) => (Number(text) > 0 ? null : "Please enter the budget."),
    work: (text) => saveHome(household, "monthly_budget_limit", Number(text)),
    onRefresh,
  });
  const amount = Number(field.value) || 0;

  const month = currentMonth();
  const { byMonth } = usePastSpends(
    household.id,
    addMonths(month, -3),
    addMonths(month, -1),
    version
  );
  // A month without any spend was before the family used Spendli
  const totals = [-3, -2, -1]
    .map((by) =>
      sumOf((byMonth[addMonths(month, by)] ?? []).filter((e) => !e.is_private))
    )
    .filter((total) => total > 0);
  const average = totals.length
    ? totals.reduce((a, b) => a + b, 0) / totals.length
    : 0;
  const idea = Math.ceil(average / 500) * 500;
  const planned = jars.reduce((t, j) => t + Number(j.monthly_limit || 0), 0);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="home-budget">Family budget for each month</Label>
        <SaveStatus status={field.status} />
      </div>
      <fieldset disabled={field.saving} {...field.around}>
        <AmountInput
          id="home-budget"
          value={field.value}
          onChange={field.change}
        />
      </fieldset>
      {average > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-[#000000]">
          <span className="py-2">
            Lately your family spent about{" "}
            <span className="font-medium">{formatCurrency(average)}</span> a
            month
          </span>
          {idea !== amount && (
            <button
              type="button"
              disabled={field.saving}
              onPointerDown={field.skipBlur}
              onClick={() => void field.commit(String(idea))}
              className="min-h-[44px] text-sm font-medium text-[#390099]"
            >
              Use {formatCurrency(idea)}
            </button>
          )}
        </div>
      )}
      {amount > 0 && planned > amount && (
        <p className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm text-[#000000]">
          Your separate budgets add up to {formatCurrency(planned)}. That is{" "}
          {formatCurrency(planned - amount)} more than this.
        </p>
      )}
      <SaveProblem error={field.error} retry={field.retry} />
    </div>
  );
}
