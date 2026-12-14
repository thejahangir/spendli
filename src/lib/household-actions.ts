import { createClient } from "@/lib/supabase/client";
import type { BudgetJar, Expense, Household, PaymentMethod } from "@/types/database";
import { formatCurrency, getMonthRange } from "@/lib/utils";

export async function adjustHouseholdBalances(
  household: Household,
  deltas: {
    cashDelta?: number;
    bankDelta?: number;
    savingsDelta?: number;
  }
) {
  const cashDelta = Number(deltas.cashDelta || 0);
  const bankDelta = Number(deltas.bankDelta || 0);
  const savingsDelta = Number(deltas.savingsDelta || 0);

  if (cashDelta === 0 && bankDelta === 0 && savingsDelta === 0) return;

  const supabase = createClient();
  const { error: rpcError } = await supabase.rpc("adjust_household_balances", {
    p_cash_delta: cashDelta,
    p_bank_delta: bankDelta,
    p_savings_delta: savingsDelta,
  });

  if (rpcError) {
    // Fallback if migration RPC is not deployed yet
    await supabase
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
  }
}

export async function deductPurseForExpense(
  household: Household,
  amount: number,
  paymentMethod: PaymentMethod
) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  if (paymentMethod === "cash") {
    await adjustHouseholdBalances(household, { cashDelta: -amount });
  } else {
    await adjustHouseholdBalances(household, { bankDelta: -amount });
  }
}

export function findJarByHints(jars: BudgetJar[], hints: string[]): string | null {
  if (!jars.length) return null;
  for (const jar of jars) {
    const lower = jar.name.toLowerCase();
    if (hints.some((hint) => lower.includes(hint))) {
      return jar.id;
    }
  }
  return jars[0].id;
}

export function findKitchenGroceriesJarId(jars: BudgetJar[]): string | null {
  return findJarByHints(jars, ["kitchen", "grocer", "food", "vegetable"]);
}

export function findVendorJarId(jars: BudgetJar[], vendorName: string): string | null {
  const lower = vendorName.toLowerCase();
  if (/maid|cook|help|clean|driver|gardener|iron/.test(lower)) {
    return findJarByHints(jars, ["maid", "help", "daily"]);
  }
  if (/milk|dairy|bread|grocer|vegetable/.test(lower)) {
    return findJarByHints(jars, ["grocer", "kitchen"]);
  }
  if (/school|tuition|bus|kid|fee/.test(lower)) {
    return findJarByHints(jars, ["school", "kid"]);
  }
  if (/rent/.test(lower)) {
    return findJarByHints(jars, ["rent", "bill"]);
  }
  return findJarByHints(jars, ["bill", "rent", "maid", "help", "daily"]);
}

export function findMarketCategoryJarId(
  jars: BudgetJar[],
  category: string
): string | null {
  const lower = category.toLowerCase();
  if (/milk|grocer|vegetable|fruit|kitchen/.test(lower)) {
    return findJarByHints(jars, ["grocer", "kitchen", "food"]);
  }
  if (/med|pharma|health|doctor/.test(lower)) {
    return findJarByHints(jars, ["medical", "health"]);
  }
  if (/home|clean|help|daily|maid/.test(lower)) {
    return findJarByHints(jars, ["maid", "help", "daily", "grocer", "kitchen"]);
  }
  if (/kid|school|fee/.test(lower)) {
    return findJarByHints(jars, ["school", "kid"]);
  }
  if (/rent/.test(lower)) {
    return findJarByHints(jars, ["rent", "bill"]);
  }
  if (/bill/.test(lower)) {
    return findJarByHints(jars, ["bill", "rent"]);
  }
  return findJarByHints(jars, ["other", "personal", "grocer", "kitchen"]);
}

export interface TrendInsight {
  id: string;
  tone: "positive" | "warning" | "info";
  message: string;
}

export function computePriceTrendInsights(allExpenses: Expense[]): TrendInsight[] {
  const now = new Date();
  const currentRange = getMonthRange(now);
  const prevRef = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevRange = getMonthRange(prevRef);

  const shared = allExpenses.filter((e) => !e.is_private);
  const currentMonthExp = shared.filter(
    (e) =>
      e.expense_date >= currentRange.startIso &&
      e.expense_date <= currentRange.endIso
  );
  const prevMonthExp = shared.filter(
    (e) =>
      e.expense_date >= prevRange.startIso &&
      e.expense_date <= prevRange.endIso
  );

  if (prevMonthExp.length === 0) {
    return [
      {
        id: "starter-insight",
        tone: "info",
        message:
          "Keep logging this month - next month Spendli will compare your bills and grocery prices automatically!",
      },
    ];
  }

  const groupSum = (list: Expense[]) => {
    const map = new Map<string, number>();
    for (const item of list) {
      const key = item.category || "Other";
      map.set(key, (map.get(key) || 0) + Number(item.amount || 0));
    }
    return map;
  };

  const currMap = groupSum(currentMonthExp);
  const prevMap = groupSum(prevMonthExp);
  const insights: TrendInsight[] = [];

  for (const [cat, currTotal] of currMap.entries()) {
    const prevTotal = prevMap.get(cat);
    if (!prevTotal || prevTotal <= 0) continue;

    const diff = currTotal - prevTotal;
    const pct = (diff / prevTotal) * 100;

    if (diff < -100 && pct <= -10) {
      insights.push({
        id: `lower-${cat}`,
        tone: "positive",
        message: `${cat} spending is ${formatCurrency(
          Math.abs(diff)
        )} lower than last month!`,
      });
    } else if (diff > 150 && pct >= 12) {
      insights.push({
        id: `higher-${cat}`,
        tone: "warning",
        message: `${cat} tracking ${formatCurrency(
          diff
        )} higher than last month.`,
      });
    }
  }

  const currOverall = currentMonthExp.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );
  const prevOverall = prevMonthExp.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );

  if (insights.length === 0 && prevOverall > 0) {
    if (currOverall <= prevOverall) {
      insights.push({
        id: "overall-good",
        tone: "positive",
        message: `Total family spending (${formatCurrency(
          currOverall
        )}) is below last month's total (${formatCurrency(prevOverall)})!`,
      });
    } else {
      insights.push({
        id: "overall-up",
        tone: "warning",
        message: `Total family spending is ${formatCurrency(
          currOverall - prevOverall
        )} above last month's total.`,
      });
    }
  }

  return insights.slice(0, 3);
}
