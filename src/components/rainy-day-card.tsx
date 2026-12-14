"use client";

import { useState } from "react";
import { PiggyBank, Plus } from "lucide-react";
import type { Household } from "@/types/database";
import { adjustHouseholdBalances } from "@/lib/household-actions";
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

interface RainyDayCardProps {
  household: Household;
  onRefresh: () => Promise<void>;
  variant?: "banner" | "tile";
}

const QUICK_CHANGE_PRESETS = [50, 100, 200, 500];

export function RainyDayCard({
  household,
  onRefresh,
  variant = "banner",
}: RainyDayCardProps) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("100");
  const [source, setSource] = useState<"cash" | "bank" | "none">("cash");
  const [saving, setSaving] = useState(false);

  const savedAmount = Number(household.rainy_day_savings || 0);

  async function handleAddChange(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    setSaving(true);
    try {
      await adjustHouseholdBalances(household, {
        savingsDelta: numeric,
        cashDelta: source === "cash" ? -numeric : 0,
        bankDelta: source === "bank" ? -numeric : 0,
      });
      setOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {variant === "tile" ? (
        <Card className="h-full bg-[#FFFFFF]">
          <CardContent className="flex h-full flex-col justify-between gap-3.5 px-4 pb-4 pt-4 sm:gap-4 sm:px-6 sm:pb-6 sm:pt-6">
            {/* Mobile (< md) 2-Tier Wallet Card Layout */}
            <div className="flex items-center justify-between gap-3 md:hidden">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
                  <PiggyBank className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#000000]">
                    Emergency Savings
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    Extra money saved for later
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#9e0059]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#9e0059]">
                Saved
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#DFE3E8] pt-3 md:hidden">
              <p className="text-2xl font-medium tracking-tight tabular-nums text-[#9e0059]">
                {formatCurrency(savedAmount)}
              </p>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#390099] px-4 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073]"
              >
                <Plus className="h-4 w-4" />
                Save Money
              </button>
            </div>

            {/* Desktop (md+) Tile Layout */}
            <div className="hidden items-start justify-between gap-3 md:flex">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-[#000000]">
                    Emergency Savings
                  </p>
                  <span className="inline-flex items-center rounded-full bg-[#9e0059]/10 px-2 py-0.5 text-[11px] font-medium text-[#9e0059]">
                    Saved
                  </span>
                </div>
                <p className="mt-1.5 text-2xl font-medium tracking-tight tabular-nums text-[#9e0059]">
                  {formatCurrency(savedAmount)}
                </p>
                <p className="mt-0.5 text-xs font-normal text-[#000000]">
                  Extra money saved for later
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
                <PiggyBank className="h-5 w-5" />
              </div>
            </div>

            <div className="hidden items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-3 md:flex">
              <span className="text-xs font-normal text-[#000000]">
                Keep saving
              </span>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#390099] px-3 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073]"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Money
              </button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-[#FFFFFF]">
          <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center sm:pt-6">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#9e0059]/10 text-[#9e0059]">
                <PiggyBank className="h-6 w-6" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-[#9e0059]/10 px-2.5 py-0.5 text-xs font-medium text-[#9e0059]">
                  Emergency Savings
                </span>
                <h3 className="mt-1 text-base font-medium text-[#000000]">
                  Emergency Savings
                </h3>
                <p className="text-2xl font-medium tracking-tight text-[#9e0059]">
                  {formatCurrency(savedAmount)}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="green"
              size="default"
              onClick={() => setOpen(true)}
              className="w-full sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Save Money
            </Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add to Emergency Savings</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddChange} className="mt-3 space-y-4">
            <div className="space-y-2">
              <Label>Quick Pick Amount</Label>
              <div className="grid grid-cols-4 gap-2">
                {QUICK_CHANGE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className={`h-9 rounded-full border text-xs font-medium transition-colors ${
                      Number(amount) === preset
                        ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                        : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                    }`}
                  >
                    +₹{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rainyAmount">Amount (₹)</Label>
              <Input
                id="rainyAmount"
                type="number"
                inputMode="decimal"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Take this money from:</Label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setSource("cash")}
                  className={`h-10 rounded-xl border px-2 text-xs font-medium sm:text-sm ${
                    source === "cash"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  Cash in Hand
                </button>
                <button
                  type="button"
                  onClick={() => setSource("bank")}
                  className={`h-10 rounded-xl border px-2 text-xs font-medium sm:text-sm ${
                    source === "bank"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  Bank & Online
                </button>
                <button
                  type="button"
                  onClick={() => setSource("none")}
                  className={`h-10 rounded-xl border px-2 text-xs font-medium sm:text-sm ${
                    source === "none"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  Extra Coin Jar
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="green"
              size="lg"
              className="w-full"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Money"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
