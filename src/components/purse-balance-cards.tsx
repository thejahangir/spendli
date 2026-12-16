"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Landmark,
  Pencil,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { MoneyTile, tileClass } from "@/components/money-tile";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import type { Household } from "@/types/database";

type Place = "cash" | "bank";

const PLACES: {
  place: Place;
  title: string;
  detail: string;
  look: "pink" | "blue";
  Icon: LucideIcon;
}[] = [
  {
    place: "cash",
    title: "Cash in Hand",
    detail: "Purse and cash box",
    look: "pink",
    Icon: Wallet,
  },
  {
    place: "bank",
    title: "Bank & Online",
    detail: "Account and UPI",
    look: "blue",
    Icon: Landmark,
  },
];

const PROBLEM = "Could not save. Check your internet and try again.";

interface PurseBalanceCardsProps {
  household: Household;
  onRefresh: () => Promise<void>;
  rainyDaySlot?: ReactNode;
}

export function PurseBalanceCards({
  household,
  onRefresh,
  rainyDaySlot,
}: PurseBalanceCardsProps) {
  const [moving, setMoving] = useState(false);
  const [correcting, setCorrecting] = useState<Place | null>(null);
  const balances = {
    cash: Number(household.cash_in_hand_balance || 0),
    bank: Number(household.bank_balance || 0),
  };

  return (
    <>
      <section aria-label="Cash and bank money" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#000000] sm:text-base">
            Cash &amp; Bank Money
          </h3>
          <button
            type="button"
            onClick={() => setMoving(true)}
            className={buttonVariants({ size: "sm" })}
          >
            <ArrowLeftRight />
            Move Money
          </button>
        </div>

        <div
          className={`grid gap-3 sm:gap-4 xl:gap-6 ${
            rainyDaySlot ? "xl:grid-cols-3" : ""
          }`}
        >
          <div className="relative grid grid-cols-2 gap-2 xl:col-span-2 xl:gap-4">
            {PLACES.map(({ place, title, detail, look, Icon }) => (
              <button
                key={place}
                type="button"
                onClick={() => setCorrecting(place)}
                className={`${tileClass} transition-shadow hover:shadow-md`}
              >
                <MoneyTile
                  look={look}
                  Icon={Icon}
                  title={title}
                  amount={balances[place]}
                  // Room for the round button between the two
                  className={place === "bank" ? "pl-7 sm:pl-8" : undefined}
                  detail={
                    balances[place] < 0 ? (
                      <span className="font-medium text-[#390099]">
                        Tap to correct
                      </span>
                    ) : (
                      detail
                    )
                  }
                  corner={
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFFFFF] text-[#000000]">
                      <Pencil aria-hidden className="h-3.5 w-3.5" />
                      <span className="sr-only">Change</span>
                    </span>
                  }
                />
              </button>
            ))}
            <button
              type="button"
              aria-label="Move money between cash and bank"
              onClick={() => setMoving(true)}
              className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-[#F4F6F8] dark:!border-[#0f172a] bg-[#FFFFFF] text-[#390099] shadow-[0_4px_12px_-2px_rgba(57,0,153,0.35)] transition-transform after:absolute after:-inset-1 active:scale-95"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          {rainyDaySlot}
        </div>
      </section>

      {moving && (
        <MoveDialog
          household={household}
          balances={balances}
          onClose={() => setMoving(false)}
          onRefresh={onRefresh}
        />
      )}
      {correcting && (
        <BalanceDialog
          household={household}
          place={correcting}
          balance={balances[correcting]}
          onClose={() => setCorrecting(null)}
          onRefresh={onRefresh}
        />
      )}
    </>
  );
}

interface DialogProps {
  household: Household;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

function MoveDialog({
  household,
  balances,
  onClose,
  onRefresh,
}: DialogProps & { balances: Record<Place, number> }) {
  const [to, setTo] = useState<Place>("cash");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const value = Number(amount);
  const isValid = Number.isFinite(value) && value > 0;
  const cashDelta = to === "cash" ? value : -value;

  async function move(event: FormEvent) {
    event.preventDefault();
    if (!isValid || saving) return;
    setSaving(true);
    setFailed(false);
    const saved = await adjustHouseholdBalances(household, {
      cashDelta,
      bankDelta: -cashDelta,
    }).catch(() => false);
    if (saved) {
      await onRefresh();
      onClose();
    } else {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Move Money</DialogTitle>
        </DialogHeader>
        <form onSubmit={move} className="mt-3 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["cash", "Bank to Cash", "Took money from ATM"],
                ["bank", "Cash to Bank", "Put cash in the bank"],
              ] as const
            ).map(([place, title, detail]) => (
              <button
                key={place}
                type="button"
                aria-pressed={to === place}
                onClick={() => setTo(place)}
                className={`min-h-[56px] rounded-xl border px-2 py-2 text-sm font-medium ${
                  to === place
                    ? "border-[#9e0059] bg-[#9e0059] text-white"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                {title}
                <span className="block text-[11px] font-normal">{detail}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="move-amount">How much? (₹)</Label>
            <Input
              id="move-amount"
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              placeholder="Like 2000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            {isValid && (
              <p className="text-xs text-[#000000]/75">
                After this: cash {formatCurrency(balances.cash + cashDelta)},
                bank {formatCurrency(balances.bank - cashDelta)}
              </p>
            )}
          </div>

          <SaveButton
            saving={saving}
            failed={failed}
            disabled={!isValid}
            label="Move Money"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BalanceDialog({
  household,
  place,
  balance,
  onClose,
  onRefresh,
}: DialogProps & { place: Place; balance: number }) {
  // Below zero is never what someone has, so that starts empty
  const [amount, setAmount] = useState(
    balance < 0 ? "" : String(Math.round(balance))
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const value = Number(amount);
  const isValid = amount.trim() !== "" && Number.isFinite(value) && value >= 0;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!isValid || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const { error } = await createClient()
        .from("households")
        .update(
          place === "cash"
            ? { cash_in_hand_balance: value }
            : { bank_balance: value }
        )
        .eq("id", household.id);
      if (error) throw error;
      await onRefresh();
      onClose();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {place === "cash" ? "Cash in Hand" : "Bank & Online"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="mt-3 space-y-4">
          {balance < 0 && (
            <p className="rounded-xl bg-[#390099]/10 p-3 text-sm text-[#000000]">
              This is below zero because your family added more spends than the
              money Spendli knew about. Enter what you have now to put it right.
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="balance-now">
              {place === "cash"
                ? "How much cash do you have now? (₹)"
                : "How much is in the bank now? (₹)"}
            </Label>
            <Input
              id="balance-now"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="Like 5000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <p className="text-xs text-[#000000]/75">
              Your spends do not change. New spends are taken off this amount.
            </p>
          </div>

          <SaveButton
            saving={saving}
            failed={failed}
            disabled={!isValid}
            label="Save"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SaveButton({
  saving,
  failed,
  disabled,
  label,
}: {
  saving: boolean;
  failed: boolean;
  disabled: boolean;
  label: string;
}) {
  return (
    <>
      {failed && (
        <p role="alert" className="text-sm text-[#ff0054]">
          {PROBLEM}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={disabled || saving}
      >
        {saving ? "Saving..." : label}
      </Button>
    </>
  );
}
