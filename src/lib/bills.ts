import { monthStart, dateInMonth, type HelperView } from "@/lib/helper-pay";
import {
  SPEND_CATEGORIES,
  findBudgetForSpend,
  toSpendCategory,
} from "@/lib/spend-categories";
import { formatShortDate, getTodayIso } from "@/lib/utils";
import type {
  AISuggestion,
  Bill,
  BillPayment,
  BudgetJar,
  Expense,
  RecurringSubscription,
  Vendor,
} from "@/types/database";

/** Sums, wording and matching for Upcoming Bills. Saving is in bill-actions. */

export const EVERY_OPTIONS = [
  { value: 1, label: "Every month" },
  { value: 2, label: "Every 2 months" },
  { value: 3, label: "Every 3 months" },
  { value: 6, label: "Every 6 months" },
  { value: 12, label: "Every year" },
];

export const REMIND_OPTIONS = [
  { value: 0, label: "On the same day" },
  { value: 1, label: "1 day before" },
  { value: 3, label: "3 days before" },
  { value: 5, label: "5 days before" },
];

/** Names only. Amounts and dates always come from the family. */
export const USUAL_BILLS: Array<{
  name: string;
  every: number;
  subscription?: boolean;
}> = [
  { name: "Electricity Bill", every: 1 },
  { name: "Water Bill", every: 1 },
  { name: "Gas Cylinder", every: 1 },
  { name: "WiFi / Broadband", every: 1 },
  { name: "Mobile Recharge", every: 1 },
  { name: "DTH / Cable", every: 1 },
  { name: "House Rent", every: 1 },
  { name: "Society Maintenance", every: 1 },
  { name: "School Fees", every: 3 },
  { name: "Insurance", every: 12 },
  { name: "Loan EMI", every: 1 },
  { name: "Netflix", every: 1, subscription: true },
];

const SUBSCRIPTION_WORDS =
  /netflix|\bprime\b|hotstar|disney|spotify|youtube|icloud|google one|sony ?liv|\bzee ?5\b|jio ?cinema|membership|\bgym\b|\bclub\b|subscription/i;

export const isSubscriptionName = (name: string) =>
  SUBSCRIPTION_WORDS.test(name);

export function billCategory(name: string): string {
  const found = toSpendCategory("", name);
  return found === "Others" ? "Bills" : found;
}

export const billBudget = (name: string, jars: BudgetJar[]) =>
  findBudgetForSpend(billCategory(name), name, jars);

// ------------------------------------------------------------ Same bill or not

// Checked from top to bottom, so the order matters
const KNOWN: Array<[RegExp, string]> = [
  [/wi-?fi|broadband|internet|fib(er|re)/, "internet"],
  [/electric|bijli/, "electricity"],
  [/\bdth\b|cable/, "tv"],
  [/piped gas|\bpng\b/, "piped gas"],
  [/cylinder|\blpg\b|cooking gas|^gas( bill)?$/, "gas"],
  [/water (bill|tax|charge)|^water$/, "water"],
  [/\brent\b/, "rent"],
  [/society|^maintenance( bill)?$/, "society"],
  [/\binsurance\b/, "insurance"],
  [/netflix/, "netflix"],
];

/** The same text for names that mean the same bill, e.g. Wi-Fi and Broadband. */
export function billKey(name: string): string {
  const text = name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const known = KNOWN.find(([words]) => words.test(text));
  if (known) return known[1];
  return (
    text
      .replace(/\b(bills?|monthly|payment)\b/g, " ")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim() || text
  );
}

const isListLabel = (category: string) =>
  SPEND_CATEGORIES.some((c) => c.label === category);

/** What a spend was for. Older spends carry the name in their category. */
const spendName = (e: Expense) =>
  (e.note ?? "").trim() || (isListLabel(e.category) ? "" : e.category.trim());

const BILL_CATEGORIES = ["Bills", "Rent & Home", "School", "Others"];

function spendKey(e: Expense): string {
  const name = spendName(e);
  if (!name) return "";
  // "Car rent" under Travel is not the house rent
  return BILL_CATEGORIES.includes(toSpendCategory(e.category, name))
    ? billKey(name)
    : name.toLowerCase();
}

/** Spends that can be a bill: shared, and not pay for a helper */
const isOpenSpend = (e: Expense) => !e.is_private && !e.vendor_id;

// ------------------------------------------------------------------ Dates

const DAY = 86_400_000;
const at = (iso: string) => new Date(`${iso}T00:00:00`).getTime();

export const daysTo = (iso: string, today = getTodayIso()) =>
  Math.round((at(iso) - at(today)) / DAY);

export const nextDate = (date: string, day: number, months: number) =>
  dateInMonth(monthStart(date, months), day);

export const dateText = (iso: string) => {
  const year = iso.slice(0, 4);
  const short = formatShortDate(iso);
  return year === getTodayIso().slice(0, 4) ? short : `${short} ${year}`;
};

export function dueText(iso: string, today = getTodayIso()): string {
  const days = daysTo(iso, today);
  if (days < -1) return `${-days} days late`;
  if (days === -1) return "1 day late";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return days <= 7 ? `Due in ${days} days` : `Due ${dateText(iso)}`;
}

export type DueGroup = "late" | "week" | "month" | "after";

export function dueGroup(iso: string, today = getTodayIso()): DueGroup {
  const days = daysTo(iso, today);
  if (days < 0) return "late";
  if (days <= 7) return "week";
  return iso.slice(0, 7) === today.slice(0, 7) ? "month" : "after";
}

// ------------------------------------------------------------------ Views

export interface BillView {
  bill: Bill;
  amount: number;
  days: number;
  group: DueGroup;
  /** Newest first */
  payments: BillPayment[];
}

/** Bills that are still running, the next one first. */
export function getBillViews(
  bills: Bill[],
  payments: BillPayment[],
  today = getTodayIso()
): BillView[] {
  return bills
    .filter((b) => b.status === "active")
    .map((bill) => ({
      bill,
      amount: Number(bill.amount || 0),
      days: daysTo(bill.due_date, today),
      group: dueGroup(bill.due_date, today),
      payments: payments
        .filter((p) => p.bill_id === bill.id)
        .sort((a, b) => b.due_date.localeCompare(a.due_date)),
    }))
    .sort(
      (a, b) =>
        a.bill.due_date.localeCompare(b.bill.due_date) ||
        a.bill.name.localeCompare(b.bill.name)
    );
}

export const isReminded = (view: BillView) =>
  view.days >= 0 && view.days <= view.bill.remind_days;

/** The bills of now, for Home, alerts and Ask Spendli */
export const toSuggestions = (views: BillView[]): AISuggestion[] =>
  views
    .filter((v) => v.group !== "after")
    .map(({ bill, amount }) => ({
      id: bill.id,
      household_id: bill.household_id,
      jar_id: bill.jar_id,
      title: bill.name,
      predicted_amount: amount,
      category: bill.category,
      expected_date: bill.due_date,
      status: "pending",
      created_at: bill.created_at,
    }));

const isPlan = ({ is_subscription, every_months }: Bill) =>
  is_subscription && (every_months === 1 || every_months === 12);

/** Ask Spendli gets every bill once: as a subscription or as a bill. */
export function forAskSpendli(views: BillView[]): {
  suggestions: AISuggestion[];
  subscriptions: RecurringSubscription[];
} {
  return {
    suggestions: toSuggestions(views.filter((v) => !isPlan(v.bill))),
    subscriptions: views
      .filter((v) => isPlan(v.bill))
      .map(({ bill, amount }) => ({
        id: bill.id,
        household_id: bill.household_id,
        title: bill.name,
        amount,
        billing_cycle: bill.every_months === 12 ? "yearly" : "monthly",
        next_due_date: bill.due_date,
        status: "active",
        detected_automatically: false,
        created_at: bill.created_at,
      })),
  };
}

export const yearlyCost = (view: BillView) =>
  (view.amount * 12) / view.bill.every_months;

// ----------------------------------------------- Spends that may be a payment

const usedSpends = (payments: BillPayment[]) =>
  new Set(payments.map((p) => p.expense_id).filter(Boolean));

export interface BillMatch {
  view: BillView;
  spend: Expense;
}

export const matchId = ({ view, spend }: BillMatch) =>
  `${view.bill.id}:${spend.id}`;

/** Spends with the name of a bill, close to its date, that nobody ticked off. */
export function findMatches(
  views: BillView[],
  spends: Expense[],
  payments: BillPayment[],
  today = getTodayIso()
): BillMatch[] {
  const used = usedSpends(payments);
  const matches: BillMatch[] = [];
  for (const view of views) {
    const key = billKey(view.bill.name);
    const spend = spends.find((e) => {
      if (!isOpenSpend(e) || used.has(e.id) || spendKey(e) !== key) return false;
      const early = daysTo(view.bill.due_date, e.expense_date);
      if (early > 15 || e.expense_date > today) return false;
      const ratio = view.amount > 0 ? Number(e.amount) / view.amount : 1;
      return ratio >= 0.4 && ratio <= 2.5;
    });
    if (spend) {
      used.add(spend.id);
      matches.push({ view, spend });
    }
  }
  return matches;
}

/** For "Already added this spend": the likely ones first, then the newest. */
export function spendChoices(
  view: BillView,
  spends: Expense[],
  payments: BillPayment[],
  today = getTodayIso()
): Expense[] {
  const used = usedSpends(payments);
  const key = billKey(view.bill.name);
  const score = (e: Expense) =>
    (spendKey(e) === key ? 2 : 0) +
    (view.amount > 0 && Math.abs(Number(e.amount) - view.amount) < 1 ? 1 : 0);
  return spends
    .filter(
      (e) => isOpenSpend(e) && !used.has(e.id) && e.expense_date <= today
    )
    .sort(
      (a, b) =>
        score(b) - score(a) || b.expense_date.localeCompare(a.expense_date)
    )
    .slice(0, 6);
}

// ---------------------------------------------------------------- History

export interface PastBill {
  id: string;
  date: string;
  amount: number;
  kind: BillPayment["kind"];
  paidBy: string | null;
  /** Against the one before it. Null when that is not known. */
  change: number | null;
}

/** Payments, and older spends with the same name from before it was a bill. */
export function billHistory(view: BillView, pastSpends: Expense[]): PastBill[] {
  const key = billKey(view.bill.name);
  const linked = usedSpends(view.payments);
  const firstDue = view.payments[view.payments.length - 1]?.due_date;
  const older = pastSpends.filter(
    (e) =>
      isOpenSpend(e) &&
      !linked.has(e.id) &&
      spendKey(e) === key &&
      daysTo(firstDue ?? view.bill.due_date, e.expense_date) > 15
  );
  const all = [
    ...view.payments.map((p) => ({
      id: p.id,
      date: p.paid_on,
      amount: Number(p.amount || 0),
      kind: p.kind,
      paidBy: p.paid_by,
    })),
    ...older.map((e) => ({
      id: e.id,
      date: e.expense_date,
      amount: Number(e.amount || 0),
      kind: "linked" as const,
      paidBy: e.user_id as string | null,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return all.map((entry, i) => {
    const before = all.slice(i + 1).find((e) => e.amount > 0);
    return {
      ...entry,
      change: entry.amount > 0 && before ? entry.amount - before.amount : null,
    };
  });
}

// -------------------------------------------------------- Bills not added yet

export interface FoundBill {
  name: string;
  /** What the family normally pays each time */
  amount: number;
  every: number;
  dueDate: string;
  subscription: boolean;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const monthNumber = (month: string) =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));

/**
 * Bills seen in the shared spends of the last year. Everything bought in one
 * month is one bill, so two recharges in a month never double the amount.
 */
export function findBills(
  spends: Expense[],
  bills: Pick<Bill, "name">[],
  vendors: Pick<Vendor, "name">[],
  today = getTodayIso()
): FoundBill[] {
  const known = new Set([...bills, ...vendors].map((b) => billKey(b.name)));
  const thisMonth = today.slice(0, 7);
  const groups = new Map<string, Expense[]>();
  for (const e of spends) {
    if (!isOpenSpend(e) || e.expense_date > today) continue;
    const key = spendKey(e);
    if (key && !known.has(key)) groups.set(key, [...(groups.get(key) ?? []), e]);
  }

  const found: FoundBill[] = [];
  for (const [key, list] of groups) {
    list.sort((a, b) => b.expense_date.localeCompare(a.expense_date));
    const name = spendName(list[0]).replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 60);
    const category = toSpendCategory(list[0].category, name);
    const byMonth = new Map<string, Expense[]>();
    for (const e of list) {
      const m = e.expense_date.slice(0, 7);
      byMonth.set(m, [...(byMonth.get(m) ?? []), e]);
    }
    const months = [...byMonth.keys()]; // newest first
    const subscription = isSubscriptionName(name);
    const sure =
      subscription ||
      KNOWN.some(([, k]) => k === key) ||
      USUAL_BILLS.some((b) => billKey(b.name) === key);
    const totals = months.map((m) =>
      byMonth.get(m)!.reduce((t, e) => t + Number(e.amount || 0), 0)
    );
    const gaps = months
      .slice(1)
      .map((m, i) => monthNumber(months[i]) - monthNumber(m));
    if (!sure) {
      // Only what clearly repeats: once a month, always about the same amount
      const usual = median(totals);
      const repeats =
        BILL_CATEGORIES.includes(category) &&
        months.length >= 3 &&
        list.length === months.length &&
        gaps.every((g) => g === gaps[0]) &&
        totals.every((t) => Math.abs(t - usual) <= usual * 0.1);
      if (!repeats) continue;
    }
    const usualGap = gaps.length ? median(gaps) : /insurance/.test(key) ? 12 : 1;
    const every = [1, 2, 3, 6, 12].reduce((best, n) =>
      Math.abs(n - usualGap) < Math.abs(best - usualGap) ? n : best
    );
    // Not seen for a long time, so it has most likely stopped
    if (monthNumber(thisMonth) - monthNumber(months[0]) > every + 1) continue;

    // This month may not be complete yet
    const complete = totals.filter((_, i) => months[i] !== thisMonth);
    const day = Math.round(
      median(
        months
          .slice(0, 6)
          .map((m) =>
            Math.min(...byMonth.get(m)!.map((e) => Number(e.expense_date.slice(8, 10))))
          )
      )
    );
    let dueDate = nextDate(`${months[0]}-01`, day, every);
    while (dueDate.slice(0, 7) < thisMonth) {
      dueDate = nextDate(dueDate, day, every);
    }
    found.push({
      name,
      amount: Math.round(median((complete.length ? complete : totals).slice(0, 6))),
      every,
      dueDate,
      subscription,
    });
  }
  return found
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, 12);
}

/** The helper that is most likely the same thing, so it is not paid twice */
export const sameHelper = (name: string, helpers: HelperView[]) =>
  name.trim()
    ? helpers.find((h) => billKey(h.vendor.name) === billKey(name))
    : undefined;
