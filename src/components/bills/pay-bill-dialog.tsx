"use client";

import { useState, type FormEvent } from "react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { focusWindow } from "@/components/bills/bill-forms";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectMenu } from "@/components/ui/select-menu";
import { createRecordId } from "@/lib/add-spend-helpers";
import { payBill } from "@/lib/bill-actions";
import { billBudget, dueText, spendChoices, type BillView } from "@/lib/bills";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import type {
  BillPayment,
  BudgetJar,
  Expense,
  Household,
  PaymentMethod,
  Profile,
} from "@/types/database";

interface PayBillDialogProps {
  view: BillView;
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  /** The last two months */
  spends: Expense[];
  payments: BillPayment[];
  onClose: () => void;
  /** Shows the Undo message */
  onPaid: (paymentId: string, message: string) => void;
  onRefresh: () => Promise<void>;
}

export function PayBillDialog({
  view,
  profile,
  household,
  jars,
  spends,
  payments,
  onClose,
  onPaid,
  onRefresh,
}: PayBillDialogProps) {
  // As it was when the window opened, so the same month is never paid twice
  const [bill] = useState(view.bill);
  // The same on every retry, so a lost answer never pays twice
  const [id] = useState(createRecordId);
  const [isOld, setIsOld] = useState(false);
  const [amountText, setAmountText] = useState(
    view.amount ? String(view.amount) : ""
  );
  const [method, setMethod] = useState<PaymentMethod>("bank");
  const [day, setDay] = useState(getTodayIso);
  const [jarId, setJarId] = useState(
    () => bill.jar_id ?? billBudget(bill.name, jars)
  );
  const [spendId, setSpendId] = useState("");
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again. It will never be paid twice."
  );

  const amount = Number(amountText) || 0;
  const choices = spendChoices(view, spends, payments);
  const inPlace = Number(
    (method === "cash"
      ? household.cash_in_hand_balance
      : household.bank_balance) || 0
  );
  const last = view.payments.find((p) => Number(p.amount) > 0);
  const more = last && amount > 0 ? amount - Number(last.amount) : 0;

  async function finish(kind: BillPayment["kind"]) {
    let saved = 0;
    const ok = await save(async () => {
      saved = await payBill({
        id,
        bill,
        kind,
        ...(kind === "paid"
          ? { amount, method, paidOn: day, jarId }
          : { paidOn: getTodayIso() }),
        ...(kind === "linked" && { expenseId: spendId }),
      });
    });
    if (ok) {
      onClose();
      onPaid(id, `${bill.name} is paid`);
      if (kind === "paid") {
        pushFamilyAlert({
          householdId: household.id,
          ...expensePhoneAlert(
            profile.full_name,
            saved,
            bill.category,
            bill.name
          ),
        });
      }
    }
    await onRefresh();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (isOld) {
      if (spendId) finish("linked");
      else setError("Please pick the spend.");
    } else if (amount <= 0) {
      setError("Please enter how much you paid.");
    } else if (!day || day > getTodayIso()) {
      setError("Please pick today or an earlier day.");
    } else {
      finish("paid");
    }
  }

  const choose = (old: boolean) => {
    setIsOld(old);
    setError(null);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle className="break-words">{bill.name}</DialogTitle>
          <p className="text-sm text-[#000000]/75">{dueText(bill.due_date)}</p>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Pill active={!isOld} onClick={() => choose(false)}>
              Add it as a spend
            </Pill>
            <Pill active={isOld} onClick={() => choose(true)}>
              Already added this spend
            </Pill>
          </div>

          {isOld ? (
            <div className="space-y-3">
              {choices.length > 0 ? (
                <div
                  role="radiogroup"
                  aria-label="Which spend was it?"
                  className="space-y-2"
                >
                  <p className="text-sm font-medium text-[#000000]">
                    Which spend was it?
                  </p>
                  {choices.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      role="radio"
                      aria-checked={spendId === e.id}
                      onClick={() => {
                        setSpendId(e.id);
                        setError(null);
                      }}
                      className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-sm text-[#000000] ${
                        spendId === e.id
                          ? "border-[#9e0059] bg-[#9e0059]/10"
                          : "border-[#D1D5DB] bg-[#FFFFFF]"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {e.note || e.category}
                        </span>
                        <span className="block text-xs text-[#000000]/75">
                          {formatShortDate(e.expense_date)}
                        </span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatCurrency(Number(e.amount))}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#000000]">
                  No shared spend found in the last two months.
                </p>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => finish("done")}
                className="min-h-[44px] w-full text-sm font-medium text-[#390099]"
              >
                It is not here. Just mark the bill as paid
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="bill-paid">How much did you pay?</Label>
                <AmountInput
                  id="bill-paid"
                  value={amountText}
                  onChange={(value) => {
                    setAmountText(value);
                    setError(null);
                  }}
                />
                {last && Math.abs(more) >= 1 && (
                  <p className="text-xs text-[#000000]/75">
                    {formatCurrency(Math.abs(more))} {more > 0 ? "more" : "less"}{" "}
                    than last time
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Paid from</Label>
                <div className="flex flex-wrap gap-2">
                  <Pill
                    active={method === "cash"}
                    onClick={() => setMethod("cash")}
                  >
                    Cash in hand
                  </Pill>
                  <Pill
                    active={method === "bank"}
                    onClick={() => setMethod("bank")}
                  >
                    Bank or UPI
                  </Pill>
                </div>
                <p className="text-xs text-[#000000]/75">
                  {inPlace < amount ? "You have only" : "You have"}{" "}
                  {formatCurrency(inPlace)} there.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-day">Paid on</Label>
                <Input
                  id="bill-day"
                  type="date"
                  max={getTodayIso()}
                  value={day}
                  onChange={(e) => {
                    setDay(e.target.value);
                    setError(null);
                  }}
                />
              </div>
              {jars.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Goes into budget</Label>
                  <SelectMenu
                    ariaLabel="Goes into budget"
                    value={jarId}
                    options={[
                      ...jars.map((j) => ({ value: j.id, label: j.name })),
                      { value: "", label: "No budget" },
                    ]}
                    onChange={setJarId}
                  />
                </div>
              )}
            </>
          )}

          <ErrorNote text={error} />
          {(!isOld || choices.length > 0) && (
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving
                ? "Saving..."
                : isOld
                  ? "Yes, That Was It"
                  : amount > 0
                    ? `Save ${formatCurrency(amount)} as Paid`
                    : "Save as Paid"}
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
