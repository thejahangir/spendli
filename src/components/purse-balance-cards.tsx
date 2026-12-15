"use client";

import { useState } from "react";
import { ArrowLeftRight, Banknote, Landmark, Pencil } from "lucide-react";
import type { Household } from "@/types/database";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PurseBalanceCardsProps {
  household: Household;
  onRefresh: () => Promise<void>;
  rainyDaySlot?: React.ReactNode;
}

export function PurseBalanceCards({
  household,
  onRefresh,
  rainyDaySlot,
}: PurseBalanceCardsProps) {
  const [moveOpen, setMoveOpen] = useState(false);
  const [direction, setDirection] = useState<"bank_to_cash" | "cash_to_bank">(
    "bank_to_cash"
  );
  const [moveAmount, setMoveAmount] = useState("");
  const [savingMove, setSavingMove] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [cashInput, setCashInput] = useState(
    String(Math.round(Number(household.cash_in_hand_balance || 0)))
  );
  const [bankInput, setBankInput] = useState(
    String(Math.round(Number(household.bank_balance || 0)))
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const cashBalance = Number(household.cash_in_hand_balance || 0);
  const bankBalance = Number(household.bank_balance || 0);

  async function handleMoveMoney(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(moveAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setSavingMove(true);
    try {
      await adjustHouseholdBalances(household, {
        cashDelta: direction === "bank_to_cash" ? amt : -amt,
        bankDelta: direction === "bank_to_cash" ? -amt : amt,
      });
      setMoveAmount("");
      setMoveOpen(false);
      await onRefresh();
    } finally {
      setSavingMove(false);
    }
  }

  function openEditBalances() {
    setCashInput(String(Math.round(cashBalance)));
    setBankInput(String(Math.round(bankBalance)));
    setEditOpen(true);
  }

  async function handleSaveStartingBalances(e: React.FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const supabase = createClient();
      await supabase
        .from("households")
        .update({
          cash_in_hand_balance: Number(cashInput) || 0,
          bank_balance: Number(bankInput) || 0,
        })
        .eq("id", household.id);

      setEditOpen(false);
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  }

  function openMoveWithDirection(dir: "bank_to_cash" | "cash_to_bank") {
    setDirection(dir);
    setMoveOpen(true);
  }

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#000000] sm:text-base">
            Cash &amp; Bank Money
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openEditBalances}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA] sm:inline-flex"
            >
              <Pencil className="h-3.5 w-3.5" />
              Set Balance
            </button>
            <button
              type="button"
              onClick={() => openMoveWithDirection("bank_to_cash")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#390099] px-3 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073] sm:h-10 sm:px-3.5"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Move Money
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 gap-3 sm:gap-4 xl:gap-6 ${
            rainyDaySlot ? "md:grid-cols-3" : ""
          }`}
        >
          {/* Cash in Hand */}
          <Card className="h-full bg-[#FFFFFF]">
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              {/* Mobile top icon + edit row */}
              <div className="flex items-center justify-between sm:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
                  <Banknote className="h-4 w-4" />
                </div>
                <button
                  type="button"
                  aria-label="Edit cash balance"
                  onClick={openEditBalances}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:bg-[#FFFFFF]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <p className="text-xs font-medium text-[#000000]">
                      Cash in Hand
                    </p>
                    <span className="hidden items-center rounded-full bg-[#9e0059]/10 px-2 py-0.5 text-[11px] font-medium text-[#9e0059] sm:inline-flex">
                      Purse
                    </span>
                  </div>
                  <p
                    className={`mt-1 truncate text-xl font-medium tracking-tight tabular-nums sm:mt-1.5 sm:text-2xl ${
                      cashBalance < 0 ? "text-[#ff0054]" : "text-[#000000]"
                    }`}
                  >
                    {formatCurrency(cashBalance)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-normal text-[#000000] sm:text-xs">
                    Purse &amp; cash box
                  </p>
                </div>
                <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059] sm:flex">
                  <Banknote className="h-5 w-5" />
                </div>
              </div>

              {/* Mobile single-line transfer pill */}
              <button
                type="button"
                onClick={() => openMoveWithDirection("cash_to_bank")}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/10 sm:hidden"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                Move to Bank
              </button>

              {/* Desktop footer row */}
              <div className="hidden items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-3 sm:flex">
                <button
                  type="button"
                  onClick={openEditBalances}
                  className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#000000] hover:bg-[#F8F9FA]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => openMoveWithDirection("cash_to_bank")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#F8F9FA] px-3 text-xs font-medium text-[#390099] hover:bg-[#390099]/10"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Move to Bank
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Bank & Online */}
          <Card className="h-full bg-[#FFFFFF]">
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 pb-4 pt-4 sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
              {/* Mobile top icon + edit row */}
              <div className="flex items-center justify-between sm:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1e96fc]/10 text-[#1e96fc]">
                  <Landmark className="h-4 w-4" />
                </div>
                <button
                  type="button"
                  aria-label="Edit bank balance"
                  onClick={openEditBalances}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:bg-[#FFFFFF]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <p className="text-xs font-medium text-[#000000]">
                      Bank &amp; Online
                    </p>
                    <span className="hidden items-center rounded-full bg-[#1e96fc]/10 px-2 py-0.5 text-[11px] font-medium text-[#1e96fc] sm:inline-flex">
                      UPI / Card
                    </span>
                  </div>
                  <p
                    className={`mt-1 truncate text-xl font-medium tracking-tight tabular-nums sm:mt-1.5 sm:text-2xl ${
                      bankBalance < 0 ? "text-[#ff0054]" : "text-[#000000]"
                    }`}
                  >
                    {formatCurrency(bankBalance)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-normal text-[#000000] sm:text-xs">
                    Account &amp; UPI
                  </p>
                </div>
                <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1e96fc]/10 text-[#1e96fc] sm:flex">
                  <Landmark className="h-5 w-5" />
                </div>
              </div>

              {/* Mobile single-line transfer pill */}
              <button
                type="button"
                onClick={() => openMoveWithDirection("bank_to_cash")}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/10 sm:hidden"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                Move to Cash
              </button>

              {/* Desktop footer row */}
              <div className="hidden items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-3 sm:flex">
                <button
                  type="button"
                  onClick={openEditBalances}
                  className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#000000] hover:bg-[#F8F9FA]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => openMoveWithDirection("bank_to_cash")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#F8F9FA] px-3 text-xs font-medium text-[#390099] hover:bg-[#390099]/10"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Move to Cash
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Optional 3rd Card: Emergency Savings */}
          {rainyDaySlot && (
            <div className="col-span-2 md:col-span-1">{rainyDaySlot}</div>
          )}
        </div>
      </div>

      {/* Move Money Modal */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move Money Between Purse & Bank</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleMoveMoney} className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDirection("bank_to_cash")}
                className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-medium sm:text-sm ${
                  direction === "bank_to_cash"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                Bank → Cash
                <span className="block text-[11px] font-normal opacity-90">
                  ATM Withdrawal
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDirection("cash_to_bank")}
                className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-medium sm:text-sm ${
                  direction === "cash_to_bank"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                Cash → Bank
                <span className="block text-[11px] font-normal opacity-90">
                  Cash Deposit
                </span>
              </button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="moveAmt">Amount to Move (₹)</Label>
              <Input
                id="moveAmt"
                type="number"
                inputMode="decimal"
                min="1"
                placeholder="e.g. 2000"
                value={moveAmount}
                onChange={(e) => setMoveAmount(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={savingMove}
            >
              {savingMove ? "Moving..." : "Confirm Move Money"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Set Starting Balances Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Current Purse & Bank</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveStartingBalances} className="mt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cashStart">Cash in Hand (₹)</Label>
              <Input
                id="cashStart"
                type="number"
                inputMode="decimal"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bankStart">Bank & Online Balance (₹)</Label>
              <Input
                id="bankStart"
                type="number"
                inputMode="decimal"
                value={bankInput}
                onChange={(e) => setBankInput(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={savingEdit}
            >
              {savingEdit ? "Saving..." : "Save Balances"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
