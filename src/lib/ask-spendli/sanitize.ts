import { isIsoDay } from "@/lib/ask-spendli/periods";
import {
  ASK_INTENTS,
  ASK_PAGES,
  EMPTY_QUERY,
  GROUPINGS,
  type AskQuery,
  type Period,
} from "@/lib/ask-spendli/types";

/** Keeps only valid values. Used for what AI returns and what the phone sends. */

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const oneOf = <T extends string, F extends string>(
  options: readonly T[],
  value: unknown,
  fallback: F
): T | F => options.find((o) => o === value) ?? fallback;

function readPeriod(value: unknown): Period | null {
  const period = value as Partial<Period> | null | undefined;
  if (!period || !isIsoDay(period.from) || !isIsoDay(period.to)) return null;
  return period.from <= period.to
    ? { from: period.from, to: period.to }
    : { from: period.to, to: period.from };
}

export function sanitizeQuery(
  value: unknown,
  memberIds: string[]
): AskQuery | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const intent = ASK_INTENTS.find((i) => i === raw.intent);
  if (!intent) return null;
  const amount = Number(raw.amount);
  const groupBy = oneOf(GROUPINGS, raw.groupBy, "");
  const measure = oneOf(["count", "average"] as const, raw.measure, "total");
  // "Who spent the most" is sometimes sent as "biggest, by person"
  const isSplit =
    groupBy !== "" &&
    measure === "total" &&
    (intent === "biggest" || intent === "spend");
  return {
    ...EMPTY_QUERY,
    intent: isSplit ? "breakdown" : intent,
    period: readPeriod(raw.period),
    compareWith: readPeriod(raw.compareWith),
    subject: text(raw.subject, 60),
    memberId: oneOf(memberIds, raw.memberId, ""),
    payment: oneOf(["cash", "bank"] as const, raw.payment, ""),
    groupBy,
    measure,
    amount:
      Number.isFinite(amount) && amount > 0 && amount < 100_000_000
        ? Math.round(amount * 100) / 100
        : 0,
    amountIs: oneOf(["more", "less"] as const, raw.amountIs, "exact"),
    items: (Array.isArray(raw.items) ? raw.items : [])
      .slice(0, 25)
      .map((item: { name?: unknown; quantity?: unknown } | null) => ({
        name: text(item?.name, 60),
        quantity: text(item?.quantity, 20),
      }))
      .filter((item) => item.name),
    page: oneOf(ASK_PAGES, raw.page, ""),
    isPrivate: raw.isPrivate === true,
  };
}
