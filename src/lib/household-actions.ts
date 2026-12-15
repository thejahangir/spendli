import { createClient } from "@/lib/supabase/client";
import type { Household, PaymentMethod } from "@/types/database";

/** Returns false when the balance could not be updated. */
export async function adjustHouseholdBalances(
  household: Household,
  deltas: {
    cashDelta?: number;
    bankDelta?: number;
    savingsDelta?: number;
  }
): Promise<boolean> {
  const cashDelta = Number(deltas.cashDelta || 0);
  const bankDelta = Number(deltas.bankDelta || 0);
  const savingsDelta = Number(deltas.savingsDelta || 0);

  if (cashDelta === 0 && bankDelta === 0 && savingsDelta === 0) return true;

  const supabase = createClient();
  const { error: rpcError } = await supabase.rpc("adjust_household_balances", {
    p_cash_delta: cashDelta,
    p_bank_delta: bankDelta,
    p_savings_delta: savingsDelta,
  });

  if (!rpcError) return true;

  // Fallback if migration RPC is not deployed yet
  const { error: updateError } = await supabase
    .from("households")
    .update({
      cash_in_hand_balance: Number(household.cash_in_hand_balance || 0) + cashDelta,
      bank_balance: Number(household.bank_balance || 0) + bankDelta,
      rainy_day_savings: Math.max(
        0,
        Number(household.rainy_day_savings || 0) + savingsDelta
      ),
    })
    .eq("id", household.id);
  return !updateError;
}

export async function deductPurseForExpense(
  household: Household,
  amount: number,
  paymentMethod: PaymentMethod
): Promise<boolean> {
  if (!Number.isFinite(amount) || amount <= 0) return true;
  if (paymentMethod === "cash") {
    return adjustHouseholdBalances(household, { cashDelta: -amount });
  }
  return adjustHouseholdBalances(household, { bankDelta: -amount });
}
