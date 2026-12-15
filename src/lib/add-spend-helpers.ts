import type { BudgetJar, Expense } from "@/types/database";
import { findBudgetForSpend, toSpendCategory } from "@/lib/spend-categories";

export interface AddAgainChip {
  key: string;
  label: string;
  item: string;
  category: string;
  jarId: string;
  amount: number | null;
  isPrivate: boolean;
}

const STARTER_CHIPS: Array<{ item: string; category: string }> = [
  { item: "Milk", category: "Groceries" },
  { item: "Vegetables", category: "Groceries" },
  { item: "Petrol / Diesel", category: "Travel" },
  { item: "Medicines", category: "Medical" },
];

/** The spends added most often, each with its latest amount. Expects newest first. */
export function getAddAgainChips(
  expenses: Expense[],
  jars: BudgetJar[]
): AddAgainChip[] {
  const groups = new Map<string, { count: number; latest: Expense }>();
  for (const exp of expenses) {
    const label = getItemName(exp) || toSpendCategory(exp.category);
    if (!label || label.length > 26) continue;
    // Private and shared spends stay separate so a private one is never re-added as shared
    const key = `${label.toLowerCase()}|${exp.is_private}`;
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { count: 1, latest: exp });
    } else {
      group.count += 1;
      if (exp.expense_date > group.latest.expense_date) group.latest = exp;
    }
  }

  if (groups.size >= 3) {
    return [...groups.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6)
      .map(([key, { latest }]) => {
        const item = getItemName(latest);
        const category = toSpendCategory(latest.category, item);
        return {
          key,
          label: item || category,
          item,
          category,
          jarId: jars.some((j) => j.id === latest.jar_id)
            ? (latest.jar_id as string)
            : findBudgetForSpend(category, item, jars),
          amount: Number(latest.amount) || null,
          isPrivate: latest.is_private,
        };
      });
  }

  return STARTER_CHIPS.map(({ item, category }) => ({
    key: item,
    label: item,
    item,
    category,
    jarId: findBudgetForSpend(category, item, jars),
    amount: null,
    isPrivate: false,
  }));
}

function getItemName(exp: Expense): string {
  const note = (exp.note || "").trim();
  return /^evening check-in/i.test(note) ? "" : note;
}

/** Unlike formatCurrency this keeps paise, so the Save button shows the real amount. */
export function formatExactAmount(value: number): string {
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Works on plain http too, where crypto.randomUUID is not available. */
export function createRecordId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
