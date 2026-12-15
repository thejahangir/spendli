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
import { createRecordId, formatExactAmount } from "@/lib/add-spend-helpers";
import { FriendlyError, saveGoal, type MoneyPlace } from "@/lib/budget-actions";
import { getTodayIso } from "@/lib/utils";
import type { GoalJar } from "@/types/database";

const READY_GOALS = [
  { title: "School Annual Fees", icon: "graduation-cap", amount: "25000" },
  { title: "Festival Shopping", icon: "gift", amount: "15000" },
  { title: "Family Holiday", icon: "car", amount: "30000" },
  { title: "Insurance Renewal", icon: "heart-pulse", amount: "12000" },
];

function inSixMonths(): string {
  const [y, m] = getTodayIso().split("-").map(Number);
  const d = new Date(y, m + 5, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

interface GoalFormDialogProps {
  householdId: string;
  /** null makes a new goal */
  goal: GoalJar | null;
  onClose: () => void;
  onDelete: (goal: GoalJar) => void;
  onRefresh: () => Promise<void>;
}

export function GoalFormDialog({
  householdId,
  goal,
  onClose,
  onDelete,
  onRefresh,
}: GoalFormDialogProps) {
  // One id for all tries, so trying again never makes a second goal
  const [id] = useState(() => goal?.id ?? createRecordId());
  const [title, setTitle] = useState(goal?.title ?? "");
  const [icon, setIcon] = useState(goal?.icon ?? "gift");
  const [target, setTarget] = useState(
    goal ? String(Number(goal.target_amount)) : ""
  );
  const [date, setDate] = useState(goal?.target_date ?? inSixMonths());
  const { saving, error, save } = useSaving();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const done = await save(async () => {
      if (!title.trim()) throw new FriendlyError("Please give the goal a name.");
      if (!(Number(target) > 0)) {
        throw new FriendlyError("Please enter how much you need.");
      }
      if (!date) throw new FriendlyError("Please pick a date.");
      await saveGoal({
        id,
        household_id: householdId,
        title: title.trim(),
        icon,
        target_amount: Number(target),
        target_date: date,
        is_family_treat_jar:
          goal?.is_family_treat_jar ?? /treat|dinner/i.test(title),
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
          <DialogTitle>{goal ? "Edit Goal" : "New Savings Goal"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {!goal && (
            <div className="grid grid-cols-2 gap-2">
              {READY_GOALS.map((ready) => (
                <button
                  key={ready.title}
                  type="button"
                  aria-pressed={title === ready.title}
                  onClick={() => {
                    setTitle(ready.title);
                    setIcon(ready.icon);
                    setTarget(ready.amount);
                  }}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-medium ${
                    title === ready.title
                      ? "border-[#9e0059] bg-[#9e0059]/10 text-[#9e0059]"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <CategoryIcon name={ready.icon} className="h-4 w-4 shrink-0" />
                  {ready.title}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="goalTitle">What are you saving for?</Label>
            <Input
              id="goalTitle"
              placeholder="e.g. Festival Shopping"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goalTarget">How much do you need?</Label>
            <AmountInput id="goalTarget" value={target} onChange={setTarget} step={1000} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goalDate">By when?</Label>
            <Input
              id="goalDate"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? "Saving..." : goal ? "Save Changes" : "Save Goal"}
          </Button>
          {goal && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onDelete(goal)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete this goal
            </button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteGoalDialogProps {
  goal: GoalJar;
  onClose: () => void;
  onConfirm: (place: MoneyPlace) => void;
}

export function DeleteGoalDialog({
  goal,
  onClose,
  onConfirm,
}: DeleteGoalDialogProps) {
  const saved = Number(goal.saved_amount || 0);
  const [place, setPlace] = useState<MoneyPlace>("bank");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Delete {goal.title}?</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          {saved > 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-[#000000]">
                {formatExactAmount(saved)} is saved here. Where should it go?
              </p>
              <div role="group" aria-label="Where the money goes" className="flex flex-wrap gap-2">
                <Pill active={place === "bank"} onClick={() => setPlace("bank")}>
                  Back to bank
                </Pill>
                <Pill active={place === "cash"} onClick={() => setPlace("cash")}>
                  Back to cash
                </Pill>
                <Pill active={place === "none"} onClick={() => setPlace("none")}>
                  Already used
                </Pill>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#000000]">No money is saved in it.</p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="danger"
              className="flex-1"
              onClick={() => onConfirm(place)}
            >
              Delete
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
