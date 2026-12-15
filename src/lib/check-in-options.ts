import type { BudgetJar, Expense } from "@/types/database";
import { getAddAgainChips } from "@/lib/add-spend-helpers";
import { findBudgetForSpend } from "@/lib/spend-categories";

export interface CheckInOption {
  label: string;
  category: string;
  /** Empty when the spend is for the category as a whole */
  item: string;
  amount: number;
  jarId: string | null;
}

const STARTER_OPTIONS = [
  { label: "Groceries", category: "Groceries", item: "", amount: 250 },
  { label: "Milk", category: "Groceries", item: "Milk", amount: 60 },
  { label: "Maid", category: "Home Help", item: "Maid", amount: 200 },
];

/** The 3 things the family adds most often, topped up with starters for new homes. */
export function getCheckInOptions(
  expenses: Expense[],
  jars: BudgetJar[]
): CheckInOption[] {
  // Check-in spends are shared, so private ones must not shape them
  const options: CheckInOption[] = getAddAgainChips(
    expenses.filter((e) => !e.is_private),
    jars
  )
    .flatMap((chip) =>
      chip.amount === null
        ? []
        : [
            {
              label: chip.label,
              category: chip.category,
              item: chip.item,
              amount: Math.max(1, Math.round(chip.amount)),
              jarId: chip.jarId || null,
            },
          ]
    )
    .slice(0, 3);

  for (const starter of STARTER_OPTIONS) {
    if (options.length >= 3) break;
    if (options.some((o) => o.label === starter.label)) continue;
    options.push({
      ...starter,
      jarId: findBudgetForSpend(starter.category, starter.item, jars) || null,
    });
  }
  return options;
}
