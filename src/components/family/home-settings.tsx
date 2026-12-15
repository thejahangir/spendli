"use client";

import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveHome } from "@/lib/family-actions";
import { addMonths, currentMonth, sumOf } from "@/lib/past-months";
import { usePastSpends } from "@/lib/use-past-spends";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar, Household } from "@/types/database";

const SAVE_FAILED =
  "Not saved. Check your internet and try again. What you typed is still here.";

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
      </CardHeader>
      <CardContent className="space-y-5">
        <NameForm {...props} />
        <BudgetForm {...props} />
      </CardContent>
    </Card>
  );
}

function useSaved() {
  const [saved, setSaved] = useState(false);
  const showSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };
  return { saved, showSaved };
}

function SavedNote({ show }: { show: boolean }) {
  return (
    <p aria-live="polite" className="text-sm text-[#000000]">
      {show && (
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-4 w-4 text-[#008000]" />
          Saved
        </span>
      )}
    </p>
  );
}

function NameForm({ household, onRefresh }: HomeSettingsProps) {
  // Null while nothing is typed, so a change from another phone shows up
  const [typed, setTyped] = useState<string | null>(null);
  const { saving, error, setError, save } = useSaving(SAVE_FAILED);
  const { saved, showSaved } = useSaved();
  const name = typed ?? household.name;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a name.");
      return;
    }
    const ok = await save(() => saveHome(household, "name", name.trim()));
    await onRefresh();
    if (!ok) return;
    setTyped(null);
    showSaved();
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-1.5">
      <Label htmlFor="home-name">Family name</Label>
      <div className="flex gap-2">
        <Input
          id="home-name"
          autoComplete="off"
          maxLength={60}
          value={name}
          onChange={(e) => {
            setTyped(e.target.value);
            setError(null);
          }}
          className="min-w-0 flex-1"
        />
        <Button
          type="submit"
          aria-label="Save family name"
          disabled={saving || name.trim() === household.name}
          className="px-4"
        >
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
      <SavedNote show={saved} />
      <ErrorNote text={error} />
    </form>
  );
}

function BudgetForm({
  household,
  jars,
  version,
  onRefresh,
}: HomeSettingsProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const { saving, error, setError, save } = useSaving(SAVE_FAILED);
  const { saved, showSaved } = useSaved();
  const current = Number(household.monthly_budget_limit || 0);
  const value = typed ?? (current ? String(current) : "");
  const amount = Number(value) || 0;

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

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (amount <= 0) {
      setError("Please enter the budget.");
      return;
    }
    const ok = await save(() =>
      saveHome(household, "monthly_budget_limit", amount)
    );
    await onRefresh();
    if (!ok) return;
    setTyped(null);
    showSaved();
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-1.5">
      <Label htmlFor="home-budget">Family budget for each month</Label>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <AmountInput
            id="home-budget"
            value={value}
            onChange={(next) => {
              setTyped(next);
              setError(null);
            }}
          />
        </div>
        <Button
          type="submit"
          aria-label="Save family budget"
          disabled={saving || amount === current}
          className="px-4"
        >
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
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
              onClick={() => {
                setTyped(String(idea));
                setError(null);
              }}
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
      <SavedNote show={saved} />
      <ErrorNote text={error} />
    </form>
  );
}
