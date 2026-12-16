import type {
  BudgetHistoryRow,
  BudgetJar,
  Expense,
  Household,
  Profile,
} from "@/types/database";
import { toSpendCategory } from "@/lib/spend-categories";
import { formatCurrency, getMonthRange } from "@/lib/utils";

/**
 * Sums and wording for Month Wise Summary. A month is written like "2026-11".
 * "Spends" here are the shared ones, unless it says private.
 */

export const sumOf = (spends: Expense[]) =>
  spends.reduce((total, e) => total + Number(e.amount || 0), 0);

const toKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const toDate = (month: string) => new Date(`${month}-01T00:00:00`);

export const currentMonth = (now = new Date()) => toKey(now);

export function addMonths(month: string, by: number): string {
  const d = toDate(month);
  return toKey(new Date(d.getFullYear(), d.getMonth() + by, 1));
}

/** Both ends are included. Empty when the first is after the last. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) months.push(m);
  return months;
}

export const rangeOf = (month: string) => getMonthRange(toDate(month));

export const monthName = (month: string, style: "long" | "short" = "long") =>
  toDate(month).toLocaleDateString("en-IN", { month: style });

/** Short enough to stand above a bar: 950, 42.3K, 1.2L */
export function shortAmount(value: number): string {
  const trim = (n: number) => String(Number(n.toFixed(1)));
  if (value >= 99_950) return `₹${trim(value / 100_000)}L`;
  if (value >= 1_000) return `₹${trim(value / 1_000)}K`;
  return `₹${Math.round(value)}`;
}

/** Six months that hold the chosen one. The page only turns at its edges. */
export function barMonths(
  month: string,
  first: string,
  current: string
): string[] {
  let last = current;
  while (addMonths(last, -5) > month) last = addMonths(last, -6);
  const start = addMonths(last, -5);
  return monthsBetween(start < first ? first : start, last);
}

// ---------------------------------------------------------------- Budgets

export interface MonthLimits {
  family: number;
  byJar: Map<string, number>;
  /** False when today's budget has to stand in for the old one */
  remembered: boolean;
}

export function getLimits(
  month: string,
  household: Household,
  jars: BudgetJar[],
  history: BudgetHistoryRow[],
  current = currentMonth()
): MonthLimits {
  const familyNow = Number(household.monthly_budget_limit || 0);
  const now = new Map(jars.map((j) => [j.id, Number(j.monthly_limit || 0)]));
  if (month >= current) {
    return { family: familyNow, byJar: now, remembered: true };
  }
  const limitOf = (budgetId: string) => {
    const rows = history
      .filter((r) => r.budget_id === budgetId && r.month.slice(0, 7) <= month)
      .sort((a, b) => a.month.localeCompare(b.month));
    const row = rows[rows.length - 1];
    return row ? Number(row.amount) : null;
  };
  const family = limitOf(household.id);
  if (family === null) {
    return { family: familyNow, byJar: now, remembered: false };
  }
  return {
    family,
    // Without a row, this budget was made later
    byJar: new Map(jars.map((j) => [j.id, limitOf(j.id) ?? 0])),
    remembered: true,
  };
}

export interface BudgetLine {
  /** Null is for spends that are in no budget */
  jar: BudgetJar | null;
  name: string;
  spent: number;
  limit: number;
}

export const NO_BUDGET = "Not in any budget";
export const LEFT_FAMILY = "Left the family";

/** The lines always add up to all the spends. */
export function getBudgetLines(
  spends: Expense[],
  jars: BudgetJar[],
  limits: MonthLimits
): { lines: BudgetLine[]; unused: string[] } {
  const known = new Set(jars.map((j) => j.id));
  const lines: BudgetLine[] = [];
  const unused: string[] = [];
  for (const jar of jars) {
    const spent = sumOf(spends.filter((e) => e.jar_id === jar.id));
    if (spent > 0) {
      lines.push({
        jar,
        name: jar.name,
        spent,
        limit: limits.byJar.get(jar.id) ?? 0,
      });
    } else {
      unused.push(jar.name);
    }
  }
  lines.sort((a, b) => b.spent - a.spent);
  const loose = sumOf(spends.filter((e) => !known.has(e.jar_id ?? "")));
  if (loose > 0) {
    lines.push({ jar: null, name: NO_BUDGET, spent: loose, limit: 0 });
  }
  return { lines, unused };
}

// ----------------------------------------------------------------- People

export interface PersonLine {
  /** Null is for people who are not in the family any more */
  member: Profile | null;
  name: string;
  spent: number;
}

export function getPersonLines(
  spends: Expense[],
  members: Profile[],
  myId?: string
): PersonLine[] {
  const known = new Set(members.map((m) => m.id));
  const lines: PersonLine[] = members
    .map((member) => ({
      member,
      name:
        (member.full_name || "Family Member") +
        (member.id === myId ? " (You)" : ""),
      spent: sumOf(spends.filter((e) => e.user_id === member.id)),
    }))
    .sort((a, b) => b.spent - a.spent);
  const left = sumOf(spends.filter((e) => !known.has(e.user_id)));
  if (left > 0) {
    lines.push({ member: null, name: LEFT_FAMILY, spent: left });
  }
  return lines;
}

// ---------------------------------------------------- Compared with before

/** For a month that is still running, the month before counts up to the same day. */
export function upToSameDay(
  before: Expense[],
  isCurrent: boolean,
  now = new Date()
): Expense[] {
  if (!isCurrent) return before;
  return before.filter(
    (e) => Number(e.expense_date.slice(8, 10)) <= now.getDate()
  );
}

/** One plain line about the month. */
export function describeMonth(
  month: string,
  spends: Expense[],
  before: Expense[],
  isCurrent: boolean,
  now = new Date()
): { total: string; compare: string | null } {
  const total = Math.round(sumOf(spends));
  const was = Math.round(sumOf(upToSameDay(before, isCurrent, now)));
  const name = monthName(month);
  const beforeName = monthName(addMonths(month, -1));
  const text = isCurrent
    ? `Your family has spent ${formatCurrency(total)} in ${name} so far.`
    : `Your family spent ${formatCurrency(total)} in ${name}.`;
  if (was === 0 || total === 0) return { total: text, compare: null };
  const than = isCurrent
    ? `by this day in ${beforeName}`
    : `in ${beforeName}`;
  const diff = total - was;
  return {
    total: text,
    compare:
      diff === 0
        ? `That is the same as ${than}.`
        : `That is ${formatCurrency(Math.abs(diff))} ${
            diff > 0 ? "more" : "less"
          } than ${than}.`,
  };
}

export type JarNames = Map<string, string>;

/** The budget it is in, or else the kind of spend. */
export const groupName = (e: Expense, jarNames: JarNames) =>
  jarNames.get(e.jar_id ?? "") ?? toSpendCategory(e.category, e.note ?? "");

export interface Change {
  name: string;
  /** Above zero means more was spent */
  by: number;
}

const SMALL_CHANGE = 100;

/** The three biggest rises and the three biggest drops. */
export function getChanges(
  spends: Expense[],
  before: Expense[],
  jarNames: JarNames
): { up: Change[]; down: Change[] } {
  if (!spends.length || !before.length) return { up: [], down: [] };
  const byName = new Map<string, number>();
  const count = (list: Expense[], sign: number) => {
    for (const e of list) {
      const name = groupName(e, jarNames);
      byName.set(name, (byName.get(name) ?? 0) + sign * Number(e.amount || 0));
    }
  };
  count(spends, 1);
  count(before, -1);
  const all = [...byName].map(([name, by]) => ({ name, by: Math.round(by) }));
  return {
    up: all
      .filter((c) => c.by >= SMALL_CHANGE)
      .sort((a, b) => b.by - a.by)
      .slice(0, 3),
    down: all
      .filter((c) => c.by <= -SMALL_CHANGE)
      .sort((a, b) => a.by - b.by)
      .slice(0, 3),
  };
}

export interface Glance {
  biggest: Expense;
  topDay: { day: string; total: number };
  perDay: number;
}

export function getGlance(
  month: string,
  spends: Expense[],
  isCurrent: boolean,
  now = new Date()
): Glance | null {
  if (!spends.length) return null;
  const byDay = new Map<string, number>();
  for (const e of spends) {
    byDay.set(
      e.expense_date,
      (byDay.get(e.expense_date) ?? 0) + Number(e.amount || 0)
    );
  }
  const [day, total] = [...byDay].sort((a, b) => b[1] - a[1])[0];
  const days = isCurrent
    ? now.getDate()
    : Number(rangeOf(month).endIso.slice(8, 10));
  return {
    biggest: spends.reduce((a, b) =>
      Number(b.amount) > Number(a.amount) ? b : a
    ),
    topDay: { day, total },
    perDay: sumOf(spends) / days,
  };
}

// ------------------------------------------------------------------- Year

export interface YearSummary {
  total: number;
  /** Per finished month. Null while no month is finished. */
  average: number | null;
  months: Array<{ month: string; total: number }>;
  highest: string | null;
  lowest: string | null;
}

export function getYear(
  months: string[],
  spendsOf: (month: string) => Expense[],
  current = currentMonth()
): YearSummary {
  const rows = months.map((month) => ({
    month,
    total: sumOf(spendsOf(month)),
  }));
  const done = rows.filter((r) => r.month < current);
  const ranked = done.filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  return {
    total: rows.reduce((t, r) => t + r.total, 0),
    average: done.length
      ? done.reduce((t, r) => t + r.total, 0) / done.length
      : null,
    months: rows,
    highest: ranked.length > 1 ? ranked[0].month : null,
    lowest: ranked.length > 1 ? ranked[ranked.length - 1].month : null,
  };
}

// ---------------------------------------------------------------- Sharing

export interface ShareData {
  homeName: string;
  title: string;
  total: number;
  limit: number;
  budgets: BudgetLine[];
  /** Null when the family chose to leave people out */
  people: PersonLine[] | null;
}

export function budgetText(total: number, limit: number): string | null {
  if (limit <= 0) return null;
  const left = Math.round(limit) - Math.round(total);
  return left >= 0
    ? `${formatCurrency(left)} under the budget of ${formatCurrency(limit)}`
    : `${formatCurrency(-left)} over the budget of ${formatCurrency(limit)}`;
}

export function buildShareText(data: ShareData): string {
  const budget = budgetText(data.total, data.limit);
  return [
    `*${data.homeName} - ${data.title}*`,
    "",
    `Family spend: *${formatCurrency(data.total)}*`,
    ...(budget ? [budget] : []),
    ...(data.budgets.length
      ? [
          "",
          "*Where it went*",
          ...data.budgets.map(
            (b) =>
              `• ${b.name}: ${formatCurrency(b.spent)}${
                b.limit > 0 ? ` of ${formatCurrency(b.limit)}` : ""
              }`
          ),
        ]
      : []),
    ...(data.people
      ? [
          "",
          "*Who spent*",
          ...data.people
            .filter((p) => p.spent > 0)
            .map((p) => `• ${p.name}: ${formatCurrency(p.spent)}`),
        ]
      : []),
    "",
    "Made with Spendli",
  ].join("\n");
}

// A cell that starts like this would run as a formula in Excel
const cell = (value: string | number) => {
  const text =
    typeof value === "string" && /^[=+\-@\t\r]/.test(value)
      ? `'${value}`
      : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** A file that Excel opens. Private spends are never part of it. */
export function buildSheet(
  spends: Expense[],
  jarNames: JarNames,
  members: Profile[]
): string {
  const names = new Map(members.map((m) => [m.id, m.full_name]));
  const rows = spends
    .filter((e) => !e.is_private)
    .sort((a, b) => a.expense_date.localeCompare(b.expense_date))
    .map((e) => [
      e.expense_date,
      e.note || e.category,
      toSpendCategory(e.category, e.note ?? ""),
      jarNames.get(e.jar_id ?? "") ?? "",
      names.get(e.user_id) || LEFT_FAMILY,
      e.payment_method === "cash" ? "Cash" : "Bank or UPI",
      Number(e.amount || 0),
    ]);
  const head = ["Date", "What for", "Type", "Budget", "Who", "Paid from", "Amount"];
  // The first mark tells Excel to read ₹ and Indian languages correctly
  return (
    "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")
  );
}
