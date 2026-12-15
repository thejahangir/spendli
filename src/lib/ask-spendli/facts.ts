import type { Expense } from "@/types/database";
import { isBringHomeNote } from "@/lib/market-list";
import { toSpendCategory } from "@/lib/spend-categories";
import { formatCurrency } from "@/lib/utils";
import {
  addDays,
  daysBetween,
  shortDay,
  thisMonth,
  untilToday,
} from "@/lib/ask-spendli/periods";
import { resolveSubject, singular, type Subject } from "@/lib/ask-spendli/subject";
import type {
  AskBar,
  AskData,
  AskQuery,
  AskSpendRow,
  Period,
} from "@/lib/ask-spendli/types";

/** Exact sums used by the answers and by the "Good to know" cards. */

export const money = (value: number) => formatCurrency(value);

export const sum = (expenses: Expense[]) =>
  expenses.reduce((total, e) => total + Number(e.amount || 0), 0);

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** "Milk, Bread and Eggs" */
export const joinNames = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export const categoryOf = (e: Expense) =>
  toSpendCategory(e.category, e.note ?? "");

export const firstName = (data: AskData, id: string) =>
  data.members.find((m) => m.id === id)?.full_name.trim().split(/\s+/)[0] ||
  "Someone";

export const inPeriod = (e: Expense, p: Period) =>
  e.expense_date >= p.from && e.expense_date <= p.to;

/** Family totals leave private spends out, as everywhere in Spendli. */
export const shared = (data: AskData, period: Period) =>
  data.expenses.filter((e) => !e.is_private && inPeriod(e, period));

/** The spends a question is about, newest first. */
export function pickSpends(
  q: AskQuery,
  data: AskData,
  period: Period | null,
  subject: Subject | null
): Expense[] {
  return data.expenses.filter(
    (e) =>
      (q.memberId === data.me.id || !e.is_private) &&
      (!q.memberId || e.user_id === q.memberId) &&
      (!q.payment || e.payment_method === q.payment) &&
      (!period || inPeriod(e, period)) &&
      (!subject || subject.matches(e))
  );
}

export const getSubject = (q: AskQuery, data: AskData) =>
  q.subject ? resolveSubject(q.subject, data.jars) : null;

export const titleOf = (e: Expense) =>
  (e.note ?? "").trim() || toSpendCategory(e.category);

/** A Bring Home or Shopping List bill with more than one item in it */
export const isMixedBill = (e: Expense) =>
  (isBringHomeNote(e.note) || (e.note ?? "").startsWith("Shopping: ")) &&
  /[,+]/.test(e.note ?? "");

export const toRow = (data: AskData) => (e: Expense): AskSpendRow => ({
  id: e.id,
  title: titleOf(e),
  date: e.expense_date,
  amount: Number(e.amount || 0),
  who: e.user_id === data.me.id ? "You" : firstName(data, e.user_id),
  isPrivate: e.is_private,
});

export function groupTotals(
  expenses: Expense[],
  keyOf: (e: Expense) => string
): Array<{ key: string; amount: number; count: number }> {
  const groups = new Map<string, { amount: number; count: number }>();
  for (const e of expenses) {
    const group = groups.get(keyOf(e)) ?? { amount: 0, count: 0 };
    group.amount += Number(e.amount || 0);
    group.count += 1;
    groups.set(keyOf(e), group);
  }
  return [...groups]
    .map(([key, g]) => ({ key, ...g }))
    .sort((a, b) => b.amount - a.amount);
}

export const toBars = (
  groups: Array<{ key: string; amount: number; count: number }>,
  total: number
): AskBar[] =>
  groups.map((g) => ({
    label: g.key,
    amount: g.amount,
    hint: total > 0 ? `${Math.round((g.amount / total) * 100)}%` : undefined,
  }));

export interface BudgetUse {
  id: string;
  name: string;
  limit: number;
  spent: number;
  left: number;
  percent: number;
}

export function getBudgets(data: AskData, month: Period): BudgetUse[] {
  const spends = shared(data, month);
  return data.jars
    .map((jar) => {
      const spent = sum(spends.filter((e) => e.jar_id === jar.id));
      const limit = Number(jar.monthly_limit || 0);
      return {
        id: jar.id,
        name: jar.name,
        limit,
        spent,
        left: limit - spent,
        percent: limit > 0 ? Math.round((spent / limit) * 100) : 0,
      };
    })
    .sort((a, b) => b.percent - a.percent || b.spent - a.spent);
}

export interface DueBill {
  title: string;
  amount: number;
  date: string;
  kind: "bill" | "subscription" | "helper";
}

/** Everything that still has to be paid, each bill once, earliest first. */
export function getDueBills(data: AskData): DueBill[] {
  const all: DueBill[] = [
    ...data.suggestions
      .filter((s) => s.status === "pending")
      .map((s) => ({
        title: s.title,
        amount: Number(s.predicted_amount || 0),
        date: s.expected_date,
        kind: "bill" as const,
      })),
    ...data.vendors
      .filter((v) => v.status === "unpaid")
      .map((v) => ({
        title: v.name,
        amount: Number(v.default_amount || 0),
        date: v.due_date,
        kind: "helper" as const,
      })),
    ...data.subscriptions
      .filter((s) => s.status === "active")
      .map((s) => ({
        title: s.title,
        amount: Number(s.amount || 0),
        date: s.next_due_date,
        kind: "subscription" as const,
      })),
  ];
  const kept: DueBill[] = [];
  for (const bill of all) {
    const name = billName(bill.title);
    const isRepeat = kept.some((k) => {
      const other = billName(k.title);
      // The same bill can be a guess, a subscription and a helper at once
      return (
        (other === name || other.includes(name) || name.includes(other)) &&
        Math.abs(daysBetween(k.date, bill.date)) <= 15
      );
    });
    if (!isRepeat) kept.push(bill);
  }
  return kept.sort((a, b) => a.date.localeCompare(b.date));
}

const billName = (title: string) =>
  singular(title)
    .replace(/\b(bill|monthly|payment|salary|pay|for|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim() || singular(title);

export function whenDue(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days < 0) return `${plural(-days, "day")} late`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days <= 14 ? `in ${days} days` : shortDay(date, today);
}

// Paid about once a month, so they must not be counted as daily spending
const MONTHLY_CATEGORIES = ["Rent & Home", "Bills", "Home Help", "School"];

export interface MonthEndGuess {
  spent: number;
  everyday: number;
  bills: number;
  total: number;
  daysLeft: number;
  /** Too few days have passed to say much */
  isEarly: boolean;
}

/** Spent so far + usual daily spending for the days left + bills still due. */
export function guessMonthEnd(data: AskData): MonthEndGuess {
  const month = thisMonth(data.today);
  const spends = shared(data, untilToday(month, data.today));
  const spent = sum(spends);
  const daysGone = daysBetween(month.from, data.today) + 1;
  const daysLeft = daysBetween(data.today, month.to);

  // The last 30 days give a steadier daily amount than a few days of this month
  const recent = { from: addDays(data.today, -29), to: data.today };
  const daily = shared(data, recent).filter(
    (e) => !MONTHLY_CATEGORIES.includes(categoryOf(e))
  );
  const oldest = daily[daily.length - 1]?.expense_date ?? data.today;
  const days = Math.max(7, daysBetween(oldest, data.today) + 1);
  const everyday = (sum(daily) / days) * daysLeft;
  const bills = getDueBills(data)
    .filter((b) => b.date <= month.to)
    .reduce((total, b) => total + b.amount, 0);
  return {
    spent,
    everyday,
    bills,
    total: spent + everyday + bills,
    daysLeft,
    isEarly: daysGone < 5,
  };
}

export interface CategoryChange {
  name: string;
  now: number;
  before: number;
  change: number;
}

export function getChanges(now: Expense[], before: Expense[]): CategoryChange[] {
  const a = new Map(groupTotals(now, categoryOf).map((g) => [g.key, g.amount]));
  const b = new Map(
    groupTotals(before, categoryOf).map((g) => [g.key, g.amount])
  );
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((name) => {
      const x = a.get(name) ?? 0;
      const y = b.get(name) ?? 0;
      return { name, now: x, before: y, change: x - y };
    })
    .sort((x, y) => y.change - x.change);
}
