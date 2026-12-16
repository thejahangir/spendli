"use client";

import { useState } from "react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatExactAmount } from "@/lib/add-spend-helpers";
import {
  FriendlyError,
  moveSavings,
  type MoneyPlace,
} from "@/lib/budget-actions";
import type { GoalJar, Household } from "@/types/database";

export type MoneyWay = "add" | "use";

interface SavingsMoneyDialogProps {
  household: Household;
  /** Leave out for Emergency Savings */
  goal?: GoalJar | null;
  startWith: MoneyWay;
  /** Filled in when adding money */
  suggested?: number;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const ADD_AMOUNTS = [100, 500, 1000, 2000];

/** Puts money into savings or takes it out again. Mount it to open it. */
export function SavingsMoneyDialog({
  household,
  goal = null,
  startWith,
  suggested,
  onClose,
  onRefresh,
}: SavingsMoneyDialogProps) {
  const name = goal ? goal.title : "Emergency Savings";
  const saved = Number((goal ? goal.saved_amount : household.rainy_day_savings) || 0);
  const [way, setWay] = useState<MoneyWay>(startWith);
  const [amount, setAmount] = useState(
    startWith === "add" && suggested ? String(suggested) : ""
  );
  const [place, setPlace] = useState<MoneyPlace>(goal ? "bank" : "cash");
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet, then look at the amount here before trying again."
  );

  const numeric = Number(amount) || 0;
  const inPlace = Number(
    (place === "cash" ? household.cash_in_hand_balance : household.bank_balance) || 0
  );
  const isMoreThanThere = way === "add" && place !== "none" && numeric > inPlace;

  function changeWay(next: MoneyWay) {
    setWay(next);
    setAmount("");
    setError(null);
    if (next === "use" && place === "none") setPlace("cash");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const done = await save(async () => {
      if (numeric <= 0) throw new FriendlyError("Please enter an amount.");
      if (way === "use" && numeric > saved) {
        throw new FriendlyError(
          `Only ${formatExactAmount(saved)} is saved here.`
        );
      }
      await moveSavings(household, goal, way === "add" ? numeric : -numeric, place);
    });
    // After a failure too, so the amounts shown are always the real ones
    await onRefresh().catch(() => {});
    if (done) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {formatExactAmount(saved)} saved now
          </p>
        </DialogHeader>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {saved > 0 && (
            <div role="group" aria-label="Add or use" className="flex flex-wrap gap-2">
              <Pill active={way === "add"} onClick={() => changeWay("add")}>
                Add money
              </Pill>
              <Pill active={way === "use"} onClick={() => changeWay("use")}>
                Use money
              </Pill>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="savingsAmount">How much?</Label>
            <AmountInput id="savingsAmount" value={amount} onChange={setAmount} />
            <div data-amounts="show" className="flex flex-wrap gap-2">
              {way === "add" ? (
                ADD_AMOUNTS.map((preset) => (
                  <Pill
                    key={preset}
                    active={numeric === preset}
                    onClick={() => setAmount(String(preset))}
                  >
                    ₹{preset.toLocaleString("en-IN")}
                  </Pill>
                ))
              ) : (
                <Pill active={numeric === saved} onClick={() => setAmount(String(saved))}>
                  All of it ({formatExactAmount(saved)})
                </Pill>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{way === "add" ? "Take it from" : "Put it into"}</Label>
            <div role="group" aria-label="Cash or bank" className="flex flex-wrap gap-2">
              <Pill active={place === "cash"} onClick={() => setPlace("cash")}>
                Cash in hand
              </Pill>
              <Pill active={place === "bank"} onClick={() => setPlace("bank")}>
                Bank or UPI
              </Pill>
              {way === "add" && (
                <Pill active={place === "none"} onClick={() => setPlace("none")}>
                  Other money
                </Pill>
              )}
            </div>
            <p className={`text-xs ${isMoreThanThere ? "text-[#ff0054]" : "text-[#000000]/75"}`}>
              {isMoreThanThere
                ? `You have only ${formatExactAmount(inPlace)} there.`
                : way === "use"
                  ? "When you spend it, add the spend as usual."
                  : place === "none"
                    ? "Your cash and bank balance will stay the same."
                    : `You have ${formatExactAmount(inPlace)} there.`}
            </p>
          </div>

          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving
              ? "Saving..."
              : `${way === "add" ? "Add" : "Use"}${
                  numeric > 0 ? ` ${formatExactAmount(numeric)}` : " money"
                }`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
