"use client";

import { useState } from "react";
import { ArrowLeftRight, Pencil, Plus } from "lucide-react";
import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { SelectMenu } from "@/components/ui/select-menu";
import { FriendlyError, moveLimit, putInBudget } from "@/lib/budget-actions";
import { spentLastMonth, type BudgetRow } from "@/lib/budget-helpers";
import { findBudgetForSpend, toSpendCategory } from "@/lib/spend-categories";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { BudgetJar, Expense, Profile } from "@/types/database";
import { SmoothList } from "@/components/ui/collapse";

const FIRST_SPENDS = 6;

const firstName = (members: Profile[], id: string, meId: string) =>
  id === meId
    ? "You"
    : (members.find((m) => m.id === id)?.full_name.trim().split(/\s+/)[0] ??
      "Family");

const titleOf = (e: Expense) =>
  (e.note ?? "").trim() || toSpendCategory(e.category);

interface BudgetDetailsProps {
  row: BudgetRow;
  expenses: Expense[];
  members: Profile[];
  meId: string;
  canMove: boolean;
  onAddSpend: () => void;
  onEdit: () => void;
  onMove: () => void;
  onClose: () => void;
}

export function BudgetDetails({
  row,
  expenses,
  members,
  meId,
  canMove,
  onAddSpend,
  onEdit,
  onMove,
  onClose,
}: BudgetDetailsProps) {
  const [showAll, setShowAll] = useState(false);
  const before = spentLastMonth(row.jar.id, expenses);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{row.jar.name}</DialogTitle>
        </DialogHeader>

        <div className="mt-3 space-y-4">
          <div className="space-y-2">
            <p className="text-2xl font-medium tabular-nums text-[#000000]">
              {row.limit > 0
                ? row.left >= 0
                  ? `${formatCurrency(row.left)} left`
                  : `${formatCurrency(-row.left)} over`
                : `${formatCurrency(row.spent)} spent`}
            </p>
            {row.limit > 0 && (
              <Progress
                value={row.percent}
                className="h-2"
                indicatorColor={row.isWarning ? "#ff0054" : "#390099"}
              />
            )}
            <p className="text-xs text-[#000000]/75">
              {row.limit > 0
                ? `${formatCurrency(row.spent)} of ${formatCurrency(row.limit)} used this month.`
                : "No monthly limit is set."}{" "}
              {before > 0
                ? `Last month it was ${formatCurrency(before)}.`
                : "Nothing was spent here last month."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onAddSpend} className="min-w-[130px] flex-1">
              <Plus className="h-4 w-4" />
              Add Spend
            </Button>
            <Button type="button" variant="outline" onClick={onEdit} className="flex-1">
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            {canMove && (
              <Button
                type="button"
                variant="outline"
                onClick={onMove}
                className="w-full"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Move money from another budget
              </Button>
            )}
          </div>

          <div>
            <h3 className="text-sm font-medium text-[#000000]">This month</h3>
            {row.spends.length === 0 ? (
              <p className="py-3 text-sm text-[#000000]/75">No spends yet.</p>
            ) : (
              <SmoothList all={showAll}>
                {(all) => (
                  <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
                    {(all ? row.spends : row.spends.slice(0, FIRST_SPENDS)).map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm text-[#000000]">{titleOf(e)}</p>
                          <p className="text-xs text-[#000000]/65">
                            {formatShortDate(e.expense_date)} •{" "}
                            {firstName(members, e.user_id, meId)}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                          {formatCurrency(Number(e.amount || 0))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SmoothList>
            )}
            {row.spends.length > FIRST_SPENDS && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className="min-h-[44px] w-full text-xs font-medium text-[#390099]"
              >
                {showAll ? "Show less" : `Show all ${row.spends.length}`}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface MoveMoneyDialogProps {
  to: BudgetRow;
  rows: BudgetRow[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function MoveMoneyDialog({
  to,
  rows,
  onClose,
  onRefresh,
}: MoveMoneyDialogProps) {
  // The budget with the most money left is the best one to take from
  const sources = rows
    .filter((r) => r.jar.id !== to.jar.id && r.limit > 0 && r.left > 0)
    .sort((a, b) => b.left - a.left);
  const [fromId, setFromId] = useState(sources[0]?.jar.id ?? "");
  const [amount, setAmount] = useState(
    to.left < 0 && sources[0]
      ? String(Math.min(Math.ceil(-to.left), Math.floor(sources[0].left)))
      : ""
  );
  const { saving, error, save } = useSaving();
  const from = sources.find((r) => r.jar.id === fromId);
  const numeric = Number(amount) || 0;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const done = await save(async () => {
      if (!from) throw new FriendlyError("Please pick a budget to take from.");
      if (numeric <= 0) throw new FriendlyError("Please enter an amount.");
      if (numeric > from.left) {
        throw new FriendlyError(
          `${from.jar.name} has only ${formatCurrency(from.left)} left.`
        );
      }
      await moveLimit(from.jar, to.jar, numeric);
    });
    await onRefresh().catch(() => {});
    if (done) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Move money to {to.jar.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label>Take from</Label>
            <SelectMenu
              ariaLabel="Take from"
              value={fromId}
              options={sources.map((r) => ({
                value: r.jar.id,
                label: r.jar.name,
                hint: `${formatCurrency(r.left)} left`,
              }))}
              onChange={setFromId}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="moveAmount">How much?</Label>
            <AmountInput id="moveAmount" value={amount} onChange={setAmount} step={100} />
          </div>
          {from && numeric > 0 && numeric <= from.left && (
            <p className="rounded-xl bg-[#F4F6F8] p-3 text-xs text-[#000000]">
              New monthly limits: {from.jar.name}{" "}
              {formatCurrency(from.limit - numeric)}, {to.jar.name}{" "}
              {formatCurrency(to.limit + numeric)}. They stay like this for the
              next months too, until you change them.
            </p>
          )}
          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? "Saving..." : "Move Money"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteBudgetDialogProps {
  row: BudgetRow;
  jars: BudgetJar[];
  meId: string;
  onClose: () => void;
  onConfirm: (moveToId: string) => void;
}

export function DeleteBudgetDialog({
  row,
  jars,
  meId,
  onClose,
  onConfirm,
}: DeleteBudgetDialogProps) {
  const [moveToId, setMoveToId] = useState("");
  const others = jars.filter((j) => j.id !== row.jar.id);
  const byOthers = row.spends.filter((e) => e.user_id !== meId).length;
  const count = row.spends.length;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Delete {row.jar.name}?</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          <p className="text-sm text-[#000000]">
            {count > 0
              ? `Its spends are not deleted. ${count} from this month will stay in Spendli.`
              : "Spends from earlier months are not deleted."}
          </p>
          {others.length > 0 && (
            <div className="space-y-1.5">
              <Label>Where should your spends go?</Label>
              <SelectMenu
                ariaLabel="Where should your spends go"
                value={moveToId}
                options={[
                  { value: "", label: "Leave them without a budget" },
                  ...others.map((j) => ({ value: j.id, label: j.name })),
                ]}
                onChange={setMoveToId}
              />
              {moveToId && byOthers > 0 && (
                <p className="text-xs text-[#000000]/75">
                  {byOthers} added by others will be left without a budget. Only
                  the person who added a spend can move it.
                </p>
              )}
            </div>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="danger"
              className="flex-1"
              onClick={() => onConfirm(moveToId)}
            >
              Delete
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface UnsortedSpendsDialogProps {
  spends: Expense[];
  jars: BudgetJar[];
  members: Profile[];
  meId: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

/** Spends that are in no budget. One tap puts each into the right one. */
export function UnsortedSpendsDialog({
  spends,
  jars,
  members,
  meId,
  onClose,
  onRefresh,
}: UnsortedSpendsDialogProps) {
  const { saving, error, save } = useSaving();

  async function put(expenseId: string, jarId: string) {
    if (!jarId) return;
    const done = await save(() => putInBudget(expenseId, jarId));
    if (done) await onRefresh().catch(() => {});
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Not in any budget</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {spends.length
              ? "Pick a budget for each spend."
              : "All done. Every spend has a budget."}
          </p>
        </DialogHeader>
        <div className="mt-3 space-y-3">
          <ErrorNote text={error} />
          <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
            {spends.map((e) => {
              const isMine = e.user_id === meId;
              const bestId = findBudgetForSpend(
                toSpendCategory(e.category, e.note ?? ""),
                e.note ?? "",
                jars
              );
              const best = jars.find((j) => j.id === bestId);
              return (
                <li key={e.id} className="space-y-2 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-[#000000]">{titleOf(e)}</p>
                      <p className="text-xs text-[#000000]/65">
                        {formatShortDate(e.expense_date)} •{" "}
                        {firstName(members, e.user_id, meId)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                      {formatCurrency(Number(e.amount || 0))}
                    </span>
                  </div>
                  {isMine ? (
                    <fieldset disabled={saving} className="flex flex-wrap gap-2">
                      {best && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => put(e.id, best.id)}
                          className="text-[#390099] sm:text-sm"
                        >
                          Put in {best.name}
                        </Button>
                      )}
                      <SelectMenu
                        ariaLabel={`Budget for ${titleOf(e)}`}
                        value=""
                        options={[
                          { value: "", label: best ? "Another one" : "Pick a budget" },
                          ...jars
                            .filter((j) => j.id !== bestId)
                            .map((j) => ({ value: j.id, label: j.name })),
                        ]}
                        onChange={(jarId) => put(e.id, jarId)}
                        className="min-w-[150px] flex-1"
                      />
                    </fieldset>
                  ) : (
                    <p className="text-xs text-[#000000]/75">
                      Only {firstName(members, e.user_id, meId)} can pick a budget
                      for this one.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <Button type="button" variant="outline" className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
