"use client";

import { useState } from "react";
import { PiggyBank, Plus } from "lucide-react";
import type { Household } from "@/types/database";
import {
  SavingsMoneyDialog,
  type MoneyWay,
} from "@/components/budgets/savings-money-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

interface RainyDayCardProps {
  household: Household;
  onRefresh: () => Promise<void>;
}

export function RainyDayCard({ household, onRefresh }: RainyDayCardProps) {
  const [way, setWay] = useState<MoneyWay | null>(null);
  const savedAmount = Number(household.rainy_day_savings || 0);

  return (
    <>
      <Card className="h-full bg-[#FFFFFF]">
        <CardContent className="flex h-full flex-col justify-between gap-3.5 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
              <PiggyBank className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#000000]">
                Emergency Savings
              </p>
              <p className="truncate text-xs font-normal text-[#000000]/75">
                Extra money saved for later
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-dashed border-[#DFE3E8] pt-3">
            <p className="text-2xl font-medium tracking-tight tabular-nums text-[#9e0059]">
              {formatCurrency(savedAmount)}
            </p>
            <div className="flex gap-2">
              {savedAmount > 0 && (
                <button
                  type="button"
                  aria-label="Use Emergency Savings"
                  onClick={() => setWay("use")}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] hover:bg-[#F8F9FA]"
                >
                  Use
                </button>
              )}
              <button
                type="button"
                aria-label="Add to Emergency Savings"
                onClick={() => setWay("add")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#390099] px-3.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073]"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {way && (
        <SavingsMoneyDialog
          household={household}
          startWith={way}
          onClose={() => setWay(null)}
          onRefresh={onRefresh}
        />
      )}
    </>
  );
}
