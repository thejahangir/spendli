import type {
  BudgetJar,
  HelperAbsence,
  HelperKind,
  HelperPayment,
  Vendor,
} from "@/types/database";
import { findBudgetForSpend, toSpendCategory } from "@/lib/spend-categories";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";

/** Sums and wording for Helpers & Monthly Pay. Saving is in helper-actions. */

/** True when migration 011 has not been run in Supabase yet. */
export const isMissingTable = (error: { code?: string } | null) =>
  error?.code === "PGRST205" || error?.code === "42P01";

export interface HelperPreset {
  label: string;
  payDay: number;
  kind: HelperKind;
}

export const HELPER_PRESETS: HelperPreset[] = [
  { label: "Maid", payDay: 5, kind: "person" },
  { label: "Cook", payDay: 5, kind: "person" },
  { label: "Driver", payDay: 5, kind: "person" },
  { label: "Car Cleaner", payDay: 5, kind: "person" },
  { label: "Tuition", payDay: 5, kind: "person" },
  { label: "Milkman", payDay: 5, kind: "delivery" },
  { label: "Newspaper", payDay: 5, kind: "delivery" },
  { label: "Wi-Fi", payDay: 10, kind: "bill" },
  { label: "Cable TV", payDay: 10, kind: "bill" },
  { label: "Society Maintenance", payDay: 10, kind: "bill" },
];

export const KIND_LABELS: Record<HelperKind, string> = {
  person: "A person who works for us",
  delivery: "Daily delivery, like milk",
  bill: "A bill",
};

export function guessKind(name: string): HelperKind {
  if (/milk|newspaper|\bpaper\b|water can|flower/i.test(name)) return "delivery";
  if (
    /wi-?fi|internet|broadband|cable|\bdth\b|society|maintenance|\brent\b|electric|\bgas\b|water|\bbills?\b|recharge|insurance|\bemi\b|subscription/i.test(
      name
    )
  ) {
    return "bill";
  }
  return "person";
}

export function payCategory(name: string, kind: HelperKind): string {
  const found = toSpendCategory("", name);
  if (kind === "person") return found === "School" ? found : "Home Help";
  return found === "Others" ? "Bills" : found;
}

export const payBudget = (name: string, kind: HelperKind, jars: BudgetJar[]) =>
  findBudgetForSpend(payCategory(name, kind), name, jars);

/** e.g. "2 days absent" or "1 day not delivered" */
export const daysText = (days: number, kind: HelperKind) =>
  `${days} day${days === 1 ? "" : "s"} ${
    kind === "delivery" ? "not delivered" : "absent"
  }`;

const p2 = (n: number) => String(n).padStart(2, "0");

/** The first day of a month, `by` months away from the given date */
export function monthStart(iso: string, by = 0): string {
  const [year, month] = iso.split("-").map(Number);
  const d = new Date(year, month - 1 + by, 1);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-01`;
}

export const monthName = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { month: "long" });

/** Day 31 becomes the last day in a shorter month. */
export function dateInMonth(month: string, day: number): string {
  const [year, m] = month.split("-").map(Number);
  const last = new Date(year, m, 0).getDate();
  return `${year}-${p2(m)}-${p2(Math.min(Math.max(day, 1), last))}`;
}

export function ordinal(day: number): string {
  const ending =
    day >= 11 && day <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${ending}`;
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (new Date(`${to}T00:00:00`).getTime() -
      new Date(`${from}T00:00:00`).getTime()) /
      86400000
  );

export interface PayAmount {
  /** Taken off for absent days */
  cut: number;
  /** Taken off because it was given early */
  earlyUsed: number;
  toPay: number;
}

export function getPayAmount(
  rate: number,
  days: number,
  early: number
): PayAmount {
  const afterDays = Math.max(0, Math.round(rate - (rate / 30) * days));
  const earlyUsed = Math.min(Math.max(0, early), afterDays);
  return { cut: rate - afterDays, earlyUsed, toPay: afterDays - earlyUsed };
}

export interface HelperView extends PayAmount {
  vendor: Vendor;
  kind: HelperKind;
  rate: number;
  payDay: number;
  /** First day of the next month that needs paying */
  month: string;
  dueDate: string;
  state: "late" | "soon" | "later" | "done";
  status: string;
  /** Not taken off from any pay yet */
  absences: HelperAbsence[];
  earlyLeft: number;
  /** Newest first */
  payments: HelperPayment[];
}

const SOON_DAYS = 3;

/** The next one to pay comes first, the paid ones last. */
export function getHelperViews(
  vendors: Vendor[],
  payments: HelperPayment[],
  absences: HelperAbsence[],
  today = getTodayIso()
): HelperView[] {
  const thisMonth = monthStart(today);
  const lastMonth = monthStart(today, -1);

  return vendors
    .map((vendor): HelperView => {
      const kind = vendor.kind ?? guessKind(vendor.name);
      const rate = Number(vendor.default_amount || 0);
      const payDay = vendor.pay_day ?? Number(vendor.due_date.slice(8, 10));
      const own = payments
        .filter((p) => p.vendor_id === vendor.id)
        .sort(
          (a, b) =>
            b.paid_on.localeCompare(a.paid_on) ||
            b.created_at.localeCompare(a.created_at)
        );

      const lastPaid = own
        .filter((p) => p.kind !== "early")
        .map((p) => p.month)
        .sort()
        .pop();
      // A missed month still shows, but only one, so old gaps never pile up
      const month = [
        lastPaid ? monthStart(lastPaid, 1) : "",
        vendor.start_month ?? thisMonth,
        lastMonth,
      ]
        .sort()
        .pop()!;

      const openDays =
        kind === "bill"
          ? []
          : absences
              .filter(
                (a) =>
                  a.vendor_id === vendor.id &&
                  !a.settled_by &&
                  a.absent_on >= lastMonth
              )
              .sort((a, b) => a.absent_on.localeCompare(b.absent_on));
      const earlyLeft = Math.max(
        0,
        own.reduce(
          (sum, p) =>
            sum +
            (p.kind === "early"
              ? Number(p.amount || 0)
              : -Number(p.early_used || 0)),
          0
        )
      );

      const dueDate = dateInMonth(month, payDay);
      const away = daysBetween(today, dueDate);
      const state =
        month > thisMonth
          ? "done"
          : away < 0
            ? "late"
            : away <= SOON_DAYS
              ? "soon"
              : "later";
      const paidNow = own.find(
        (p) => p.kind !== "early" && p.month === thisMonth
      );
      const due = formatShortDate(dueDate);
      const status =
        state === "done"
          ? paidNow?.kind === "full"
            ? `Paid on ${formatShortDate(paidNow.paid_on)}`
            : paidNow
              ? "Marked as paid"
              : `First pay on ${due}`
          : state === "late"
            ? month < thisMonth
              ? `${monthName(month)} is not paid`
              : `Late, was due ${due}`
            : away === 0
              ? "Due today"
              : away === 1
                ? "Due tomorrow"
                : `Due ${due}`;

      return {
        vendor,
        kind,
        rate,
        payDay,
        month,
        dueDate,
        state,
        status,
        absences: openDays,
        earlyLeft,
        payments: own,
        ...getPayAmount(rate, openDays.length, earlyLeft),
      };
    })
    .sort(
      (a, b) =>
        Number(a.state === "done") - Number(b.state === "done") ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.vendor.name.localeCompare(b.vendor.name)
    );
}

/**
 * Helpers as the rest of the app needs them: is this month paid, when is it
 * due, and how much is really left to pay.
 */
export const toDueVendors = (views: HelperView[]): Vendor[] =>
  views.map((v) => ({
    ...v.vendor,
    status: v.state === "done" ? "paid" : "unpaid",
    due_date: v.dueDate,
    default_amount: v.state === "done" ? v.rate : v.toPay,
  }));

export const placeText = (method: HelperPayment["payment_method"]) =>
  method === "cash" ? "in cash" : "by bank or UPI";

/** A short note the family can send to the helper */
export function paymentNote(
  payment: Pick<
    HelperPayment,
    "kind" | "amount" | "month" | "payment_method" | "paid_on" | "absent_days" | "early_used"
  >,
  kind: HelperKind
): string {
  const amount = Number(payment.amount || 0);
  const early = Number(payment.early_used || 0);
  const how = `${placeText(payment.payment_method)} on ${formatShortDate(payment.paid_on)}`;
  if (payment.kind === "early") {
    return `Paid ${formatCurrency(amount)} early, ${how}. It will come off the next pay.`;
  }
  return [
    amount > 0
      ? `Paid ${formatCurrency(amount)} for ${monthName(payment.month)}, ${how}.`
      : `${monthName(payment.month)} is fully paid.`,
    payment.absent_days > 0 ? `${daysText(payment.absent_days, kind)}.` : "",
    early > 0 ? `${formatCurrency(early)} was given early.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
