"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createRecordId } from "@/lib/add-spend-helpers";
import { FriendlyError, saveBudget } from "@/lib/budget-actions";
import {
  getBudgetIdeas,
  spentLastMonth,
  spentLastMonthOn,
  type BudgetIdea,
} from "@/lib/budget-helpers";
import { JAR_ICON_OPTIONS } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar, Expense } from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

interface BudgetFormDialogProps {
  householdId: string;
  jars: BudgetJar[];
  expenses: Expense[];
  /** null makes a new budget */
  jar: BudgetJar | null;
  idea?: BudgetIdea;
  onClose: () => void;
  onDelete: (jar: BudgetJar) => void;
  onRefresh: () => Promise<void>;
}

export function BudgetFormDialog({
  householdId,
  jars,
  expenses,
  jar,
  idea,
  onClose,
  onDelete,
  onRefresh,
}: BudgetFormDialogProps) {
  // One id for all tries, so trying again never makes a second budget
  const [id] = useState(() => jar?.id ?? createRecordId());
  const [name, setName] = useState(jar?.name ?? idea?.name ?? "");
  const [limit, setLimit] = useState(
    jar ? String(Number(jar.monthly_limit || 0)) : ""
  );
  const [icon, setIcon] = useState(jar?.icon ?? idea?.icon ?? "shopping-basket");
  const [iconsOpen, setIconsOpen] = useState(false);
  const { saving, error, save } = useSaving();

  const ideas = jar ? [] : getBudgetIdeas(jars);
  const before = jar
    ? spentLastMonth(jar.id, expenses)
    : spentLastMonthOn(name, expenses);
  // Rounded up, so the budget is not full on the last day
  const suggested = Math.ceil(before / 100) * 100;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const done = await save(async () => {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError("Please give the budget a name.");
      const isTaken = jars.some(
        (j) =>
          j.id !== id && j.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (isTaken) {
        throw new FriendlyError(`You already have a budget called ${cleanName}.`);
      }
      if (!(Number(limit) > 0)) {
        throw new FriendlyError("Please enter a monthly limit.");
      }
      await saveBudget({
        id,
        household_id: householdId,
        name: cleanName,
        monthly_limit: Number(limit),
        icon,
      });
    });
    if (!done) return;
    await onRefresh().catch(() => {});
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{jar ? `Edit ${jar.name}` : "New Budget"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {ideas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ideas.map((option) => (
                <Pill
                  key={option.name}
                  active={name === option.name}
                  onClick={() => {
                    setName(option.name);
                    setIcon(option.icon);
                  }}
                >
                  {option.name}
                </Pill>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="budgetName">Budget name</Label>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Change picture"
                aria-expanded={iconsOpen}
                onClick={() => setIconsOpen((v) => !v)}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#9e0059]"
              >
                <CategoryIcon name={icon} className="h-5 w-5" />
              </button>
              <Input
                id="budgetName"
                placeholder="e.g. Groceries"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-w-0 flex-1"
              />
            </div>
          </div>

          <Collapse open={iconsOpen}>
            <div role="group" aria-label="Picture" className="grid grid-cols-6 gap-2">
              {JAR_ICON_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={option.label}
                  title={option.label}
                  aria-pressed={icon === option.id}
                  onClick={() => {
                    setIcon(option.id);
                    setIconsOpen(false);
                  }}
                  className={`flex h-11 items-center justify-center rounded-xl border ${
                    icon === option.id
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <CategoryIcon name={option.id} className="h-5 w-5" />
                </button>
              ))}
            </div>
          </Collapse>

          <div className="space-y-1.5">
            <Label htmlFor="budgetLimit">Limit for each month</Label>
            <AmountInput id="budgetLimit" value={limit} onChange={setLimit} step={500} />
            {before > 0 && (
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="text-xs text-[#000000]/75">
                  You spent {formatCurrency(before)} last month.
                </p>
                {Number(limit) !== suggested && (
                  <button
                    type="button"
                    onClick={() => setLimit(String(suggested))}
                    className="min-h-[40px] text-xs font-medium text-[#390099]"
                  >
                    Use {formatCurrency(suggested)}
                  </button>
                )}
              </div>
            )}
          </div>

          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? "Saving..." : jar ? "Save Changes" : "Save Budget"}
          </Button>
          {jar && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onDelete(jar)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete this budget
            </button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
