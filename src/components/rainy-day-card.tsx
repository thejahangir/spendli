"use client";

import { useState } from "react";
import { Plus, Umbrella } from "lucide-react";
import type { Household } from "@/types/database";
import {
  SavingsMoneyDialog,
  type MoneyWay,
} from "@/components/budgets/savings-money-dialog";
import { MoneyTile, tileClass } from "@/components/money-tile";
import { buttonVariants } from "@/components/ui/button";

interface RainyDayCardProps {
  household: Household;
  onRefresh: () => Promise<void>;
}

/** How long the savings would last, going by the family's monthly budget */
function describeSavings(saved: number, monthlyBudget: number): string {
  if (saved <= 0) return "For sudden needs, like a doctor or a repair";
  if (monthlyBudget <= 0) return "Kept safe for sudden needs";
  const days = Math.floor(saved / (monthlyBudget / 30));
  if (days < 1) return "Less than a day of home spends";
  if (days < 60) {
    return `Enough for about ${days} ${days === 1 ? "day" : "days"} at home`;
  }
  return `Enough for about ${Math.floor(days / 30)} months at home`;
}

export function RainyDayCard({ household, onRefresh }: RainyDayCardProps) {
  const [way, setWay] = useState<MoneyWay | null>(null);
  const saved = Number(household.rainy_day_savings || 0);

  return (
    <>
      <div className={tileClass}>
        <MoneyTile
          look="orange"
          Icon={Umbrella}
          title="Money kept for emergencies"
          amount={saved}
          detail={describeSavings(
            saved,
            Number(household.monthly_budget_limit || 0)
          )}
          corner={
            <span className="flex gap-2">
              {saved > 0 && (
                <button
                  type="button"
                  aria-label="Use emergency money"
                  onClick={() => setWay("use")}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Use
                </button>
              )}
              <button
                type="button"
                aria-label="Add emergency money"
                onClick={() => setWay("add")}
                className={buttonVariants({ size: "sm" })}
              >
                <Plus />
                Add
              </button>
            </span>
          }
        />
      </div>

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
