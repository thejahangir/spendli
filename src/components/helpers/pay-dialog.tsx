"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, MessageCircle, Minus, Plus } from "lucide-react";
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
import { SelectMenu } from "@/components/ui/select-menu";
import { createRecordId } from "@/lib/add-spend-helpers";
import { payHelper } from "@/lib/helper-actions";
import {
  daysText,
  getPayAmount,
  monthName,
  payBudget,
  payCategory,
  paymentNote,
  type HelperView,
} from "@/lib/helper-pay";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { buildWhatsAppUrl, formatCurrency, getTodayIso } from "@/lib/utils";
import type {
  BudgetJar,
  HelperPayment,
  Household,
  PaymentMethod,
  Profile,
} from "@/types/database";

interface PayDialogProps {
  view: HelperView;
  /** "early" gives some money before the pay day */
  mode: "full" | "early";
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const MAX_DAYS = 30;

export function PayDialog({
  view,
  mode,
  profile,
  household,
  jars,
  onClose,
  onRefresh,
}: PayDialogProps) {
  const { vendor, kind, rate } = view;
  const isEarly = mode === "early";
  // The same on every retry, so a lost answer never pays twice
  const [id] = useState(createRecordId);
  const [days, setDays] = useState(view.absences.length);
  // null means "use what Spendli worked out"
  const [typed, setTyped] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>(
    () => view.payments[0]?.payment_method ?? "cash"
  );
  const [jarId, setJarId] = useState(() => payBudget(vendor.name, kind, jars));
  const [done, setDone] = useState<{ text: string; note: string } | null>(null);
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again. It will never be paid twice."
  );

  const { cut, earlyUsed, toPay } = getPayAmount(rate, days, view.earlyLeft);
  const suggested = isEarly || rate <= 0 ? "" : String(toPay);
  const amountText = typed ?? suggested;
  const amount = Number(amountText) || 0;
  const isNothingLeft = !isEarly && rate > 0 && toPay === 0 && amount === 0;
  const extra = !isEarly && rate > 0 ? amount - toPay : 0;
  const inPlace = Number(
    (method === "cash"
      ? household.cash_in_hand_balance
      : household.bank_balance) || 0
  );

  async function pay(payKind: HelperPayment["kind"]) {
    if (payKind !== "skip" && amount <= 0 && !isNothingLeft) {
      setError("Please enter the amount.");
      return;
    }
    const isSkip = payKind === "skip";
    const category = payCategory(vendor.name, kind);
    const spendNote = isEarly
      ? `${vendor.name} (given early)`
      : days > 0
        ? `${vendor.name} (${daysText(days, kind)})`
        : vendor.name;
    const paidOn = getTodayIso();
    let saved = 0;
    const ok = await save(async () => {
      saved = await payHelper({
        id,
        vendor,
        kind: payKind,
        month: view.month,
        amount: isSkip ? 0 : amount,
        method,
        paidOn,
        category,
        note: spendNote,
        jarId,
        absentDays: isEarly ? 0 : days,
        absences: isEarly ? [] : view.absences,
        earlyUsed: isEarly ? 0 : earlyUsed,
      });
    });
    if (!ok) return;

    setDone({
      text: isSkip
        ? `${monthName(view.month)} is marked as paid`
        : saved > 0
          ? `${formatCurrency(saved)} paid to ${vendor.name}`
          : `${monthName(view.month)} is fully paid`,
      note: isSkip
        ? ""
        : paymentNote(
            {
              kind: payKind,
              amount: saved,
              month: view.month,
              payment_method: method,
              paid_on: paidOn,
              absent_days: isEarly ? 0 : days,
              early_used: isEarly ? 0 : earlyUsed,
            },
            kind
          ),
    });
    if (saved > 0) {
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(profile.full_name, saved, category, spendNote),
      });
    }
    await onRefresh();
  }

  if (done) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{isEarly ? "Saved" : "Paid"}</DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#008000]" />
            <div role="status" className="space-y-1">
              <p className="text-base font-medium text-[#000000]">{done.text}</p>
              {isEarly && (
                <p className="text-sm text-[#000000]/75">
                  It will come off the next pay.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {done.note && (
                <Button asChild variant="outline" className="flex-1">
                  <a
                    href={buildWhatsAppUrl(done.note)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Send on WhatsApp
                  </a>
                </Button>
              )}
              <Button type="button" className="flex-1" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const stepClass =
    "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#390099] hover:bg-[#F8F9FA] disabled:opacity-40";

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {isEarly ? `Give money early to ${vendor.name}` : `Pay ${vendor.name}`}
          </DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {isEarly
              ? "It comes off the next pay by itself."
              : `For ${monthName(view.month)}`}
          </p>
        </DialogHeader>

        <form
          noValidate
          className="mt-3 space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            pay(isEarly ? "early" : "full");
          }}
        >
          {!isEarly && rate > 0 && (
            <div className="space-y-2 rounded-xl bg-[#F8F9FA] p-3 text-sm text-[#000000]">
              <div className="flex justify-between gap-3">
                <span>Monthly pay</span>
                <span className="font-medium tabular-nums">
                  {formatCurrency(rate)}
                </span>
              </div>
              {kind !== "bill" && (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p>{kind === "delivery" ? "Not delivered" : "Absent days"}</p>
                    {cut > 0 && (
                      <p className="text-xs text-[#000000]/75">
                        −{formatCurrency(cut)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="One day less"
                      disabled={days === 0}
                      onClick={() => setDays((d) => Math.max(0, d - 1))}
                      className={stepClass}
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span
                      aria-live="polite"
                      className="min-w-[32px] text-center font-medium tabular-nums"
                    >
                      {days}
                    </span>
                    <button
                      type="button"
                      aria-label="One day more"
                      disabled={days === MAX_DAYS}
                      onClick={() => setDays((d) => Math.min(MAX_DAYS, d + 1))}
                      className={stepClass}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
              {earlyUsed > 0 && (
                <div className="flex justify-between gap-3">
                  <span>Given early</span>
                  <span className="tabular-nums">−{formatCurrency(earlyUsed)}</span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pay-amount">
              {isEarly ? "How much?" : "You pay"}
            </Label>
            <AmountInput
              id="pay-amount"
              value={amountText}
              onChange={(value) => {
                setTyped(value);
                setError(null);
              }}
            />
            {extra !== 0 && typed !== null && (
              <p className="text-xs text-[#000000]/75">
                {extra > 0
                  ? `${formatCurrency(extra)} more than worked out, like a bonus.`
                  : `${formatCurrency(-extra)} less than worked out.`}{" "}
                <button
                  type="button"
                  onClick={() => setTyped(null)}
                  className="min-h-[32px] font-medium text-[#390099]"
                >
                  Use {formatCurrency(toPay)}
                </button>
              </p>
            )}
          </div>

          {!isNothingLeft && (
            <>
              <div className="space-y-1.5">
                <Label>Pay from</Label>
                <div className="flex flex-wrap gap-2">
                  <Pill active={method === "cash"} onClick={() => setMethod("cash")}>
                    Cash in hand
                  </Pill>
                  <Pill active={method === "bank"} onClick={() => setMethod("bank")}>
                    Bank or UPI
                  </Pill>
                </div>
                <p className="text-xs text-[#000000]/75">
                  {inPlace < amount ? "You have only" : "You have"}{" "}
                  {formatCurrency(inPlace)} there.
                </p>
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

          <div className="space-y-1">
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving
                ? "Saving..."
                : isNothingLeft
                  ? "Mark as Paid"
                  : amount > 0
                    ? `${isEarly ? "Give" : "Pay"} ${formatCurrency(amount)}`
                    : isEarly
                      ? "Give Money"
                      : "Pay"}
            </Button>
            {!isEarly && !isNothingLeft && (
              <button
                type="button"
                disabled={saving}
                onClick={() => pay("skip")}
                className="min-h-[44px] w-full text-xs font-medium text-[#390099] disabled:opacity-50"
              >
                Already paid? Mark it without adding a spend
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
