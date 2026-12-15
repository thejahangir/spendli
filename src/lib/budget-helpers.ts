import type { BudgetJar, Expense } from "@/types/database";
import { SPEND_CATEGORIES, toSpendCategory } from "@/lib/spend-categories";
import { formatCurrency, getMonthRange } from "@/lib/utils";

/** Sums and wording for the Monthly Budgets page. Private spends never count. */

const sum = (expenses: Expense[]) =>
  expenses.reduce((total, e) => total + Number(e.amount || 0), 0);

export interface BudgetRow {
  jar: BudgetJar;
  spends: Expense[];
  spent: number;
  limit: number;
  left: number;
  percent: number;
  isWarning: boolean;
  /** Short status, e.g. "Going fast: 70% used, 16 days left" */
  status: string;
}

// Usually paid once a month, so being "fast" means nothing for these
const PAID_ONCE = ["Rent & Home", "Bills", "Home Help", "School"];

export function getMonthProgress(now = new Date()) {
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return {
    /** Today is counted, as on Home */
    daysLeft: days - now.getDate() + 1,
    percentGone: (now.getDate() / days) * 100,
  };
}

function describe(
  row: Pick<BudgetRow, "jar" | "spends" | "left" | "limit" | "percent">,
  now: Date
): Pick<BudgetRow, "isWarning" | "status"> {
  const percent = Math.round(row.percent);
  if (row.limit <= 0) return { isWarning: false, status: "No limit set" };
  if (row.left < 0) {
    return { isWarning: true, status: "Limit crossed" };
  }
  if (row.left === 0) return { isWarning: true, status: "Fully used" };
  if (row.percent > 85) {
    return { isWarning: true, status: `Almost full, ${percent}% used` };
  }
  const { daysLeft, percentGone } = getMonthProgress(now);
  const isFast =
    row.percent >= 50 &&
    row.percent > percentGone + 20 &&
    row.spends.length >= 3 &&
    !PAID_ONCE.includes(toSpendCategory(row.jar.name));
  return isFast
    ? {
        isWarning: true,
        status: `Going fast: ${percent}% used, ${daysLeft} days left`,
      }
    : { isWarning: false, status: `${percent}% used` };
}

/** The fullest budget first, so the ones that need care are on top. */
export function getBudgetRows(
  jars: BudgetJar[],
  monthExpenses: Expense[],
  now = new Date()
): BudgetRow[] {
  return jars
    .map((jar) => {
      const spends = monthExpenses.filter(
        (e) => !e.is_private && e.jar_id === jar.id
      );
      const spent = sum(spends);
      const limit = Number(jar.monthly_limit || 0);
      const row = {
        jar,
        spends,
        spent,
        limit,
        left: limit - spent,
        percent: limit > 0 ? (spent / limit) * 100 : 0,
      };
      return { ...row, ...describe(row, now) };
    })
    .sort((a, b) => b.percent - a.percent || b.spent - a.spent);
}

export interface MonthPlan {
  familyLimit: number;
  spent: number;
  left: number;
  perDay: number;
  daysLeft: number;
  planned: number;
}

export function getMonthPlan(
  familyLimit: number,
  jars: BudgetJar[],
  monthExpenses: Expense[],
  now = new Date()
): MonthPlan {
  const spent = sum(monthExpenses.filter((e) => !e.is_private));
  const { daysLeft } = getMonthProgress(now);
  const left = familyLimit - spent;
  return {
    familyLimit,
    spent,
    left,
    daysLeft,
    perDay: Math.floor(Math.max(0, left) / daysLeft),
    planned: jars.reduce((t, j) => t + Number(j.monthly_limit || 0), 0),
  };
}

function lastMonth(expenses: Expense[], now: Date): Expense[] {
  const { startIso, endIso } = getMonthRange(
    new Date(now.getFullYear(), now.getMonth() - 1, 1)
  );
  return expenses.filter(
    (e) =>
      !e.is_private && e.expense_date >= startIso && e.expense_date <= endIso
  );
}

export const spentLastMonth = (
  jarId: string,
  expenses: Expense[],
  now = new Date()
) => sum(lastMonth(expenses, now).filter((e) => e.jar_id === jarId));

/** For a new budget: last month's spends of the kind its name describes. */
export function spentLastMonthOn(
  name: string,
  expenses: Expense[],
  now = new Date()
): number {
  const category = toSpendCategory(name);
  if (!name.trim() || category === "Others") return 0;
  return sum(
    lastMonth(expenses, now).filter(
      (e) => toSpendCategory(e.category, e.note ?? "") === category
    )
  );
}

export const getUnsorted = (monthExpenses: Expense[]) =>
  monthExpenses.filter((e) => !e.is_private && !e.jar_id);

export interface BudgetIdea {
  name: string;
  icon: string;
}

const IDEA_ICONS: Record<string, string> = {
  Groceries: "shopping-basket",
  Bills: "receipt",
  "Rent & Home": "home",
  "Home Help": "sparkles",
  Medical: "heart-pulse",
  School: "graduation-cap",
  Travel: "car",
  Others: "wallet",
};

/** Ready names that the family has no budget for yet. */
export function getBudgetIdeas(jars: BudgetJar[]): BudgetIdea[] {
  const used = jars.map((j) => j.name.toLowerCase());
  return SPEND_CATEGORIES.filter(
    (c) =>
      !used.some(
        (name) =>
          name.includes(c.label.toLowerCase()) ||
          c.budgetHints.some((hint) => name.includes(hint))
      )
  ).map((c) => ({ name: c.label, icon: IDEA_ICONS[c.label] ?? "wallet" }));
}
