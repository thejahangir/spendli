import type { Period } from "@/lib/ask-spendli/types";

/** Date helpers that work on plain YYYY-MM-DD text, so time zones cannot shift a day. */

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const MONTH_PATTERN =
  "january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";
const SHORT = MONTHS.map((m) => m[0].toUpperCase() + m.slice(1, 3));

const pad = (n: number) => String(n).padStart(2, "0");

export const isIsoDay = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  addDays(value, 0) === value;

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86_400_000
  );
}

/** The whole month, e.g. (2026, 12). Months outside 1-12 roll over. */
export function monthPeriod(year: number, month: number): Period {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const last = new Date(Date.UTC(year, month, 0, 12));
  return {
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
  };
}

const yearOf = (iso: string) => Number(iso.slice(0, 4));
const monthOf = (iso: string) => Number(iso.slice(5, 7));
const dayOf = (iso: string) => Number(iso.slice(8, 10));

export const thisMonth = (today: string, offset = 0): Period =>
  monthPeriod(yearOf(today), monthOf(today) + offset);

const thisYear = (today: string, offset = 0): Period => ({
  from: `${yearOf(today) + offset}-01-01`,
  to: `${yearOf(today) + offset}-12-31`,
});

/** Weeks start on Monday, like everywhere else in Spendli. */
function thisWeek(today: string, offset = 0): Period {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = addDays(today, -((weekday + 6) % 7) + offset * 7);
  return { from: monday, to: addDays(monday, 6) };
}

export const samePeriod = (a: Period, b: Period) =>
  a.from === b.from && a.to === b.to;

const isWholeMonth = (p: Period) =>
  samePeriod(p, monthPeriod(yearOf(p.from), monthOf(p.from)));
const isWholeYear = (p: Period) =>
  p.from.endsWith("-01-01") && p.to === `${yearOf(p.from)}-12-31`;

export function shortDay(iso: string, today: string): string {
  const year = yearOf(iso) === yearOf(today) ? "" : ` ${yearOf(iso)}`;
  return `${dayOf(iso)} ${SHORT[monthOf(iso) - 1]}${year}`;
}

/** "this month", "March 2026", "1 Dec to 5 Dec" */
export function describePeriod(p: Period, today: string): string {
  if (samePeriod(p, { from: today, to: today })) return "today";
  const yesterday = addDays(today, -1);
  if (samePeriod(p, { from: yesterday, to: yesterday })) return "yesterday";
  if (samePeriod(p, thisWeek(today))) return "this week";
  if (samePeriod(p, thisWeek(today, -1))) return "last week";
  if (samePeriod(p, thisMonth(today))) return "this month";
  if (samePeriod(p, thisMonth(today, -1))) return "last month";
  if (samePeriod(p, thisYear(today))) return "this year";
  if (samePeriod(p, thisYear(today, -1))) return "last year";
  if (isWholeMonth(p)) {
    const name = MONTHS[monthOf(p.from) - 1];
    return `in ${name[0].toUpperCase()}${name.slice(1)}${
      yearOf(p.from) === yearOf(today) ? "" : ` ${yearOf(p.from)}`
    }`;
  }
  if (isWholeYear(p)) return `in ${yearOf(p.from)}`;
  if (p.from === p.to) return `on ${shortDay(p.from, today)}`;
  return `from ${shortDay(p.from, today)} to ${shortDay(p.to, today)}`;
}

/** AI writes "this month" as 1st to today. Turns that back into the month. */
export function toWholePeriod(p: Period, today: string): Period {
  if (p.to !== today || p.from === p.to) return p;
  return (
    [thisMonth(today), thisYear(today)].find((w) => w.from === p.from) ?? p
  );
}

/** Cuts off the days that have not happened yet. */
export function untilToday(p: Period, today: string): Period {
  return p.from <= today && p.to > today ? { from: p.from, to: today } : p;
}

/**
 * The period to compare with. A month that is still running is compared with
 * the same days of the month before, so half a month never meets a full one.
 */
export function periodBefore(p: Period, today: string): Period {
  const running = p.from <= today && p.to > today;
  if (isWholeMonth(p) || isWholeYear(p)) {
    const before = isWholeYear(p)
      ? thisYear(p.from, -1)
      : monthPeriod(yearOf(p.from), monthOf(p.from) - 1);
    if (!running) return before;
    const to = addDays(before.from, daysBetween(p.from, today));
    return { from: before.from, to: to > before.to ? before.to : to };
  }
  const days = daysBetween(p.from, p.to) + 1;
  const before = { from: addDays(p.from, -days), to: addDays(p.to, -days) };
  return running
    ? { from: before.from, to: addDays(today, -days) }
    : before;
}

/** "Than last week" means this week is compared, and so on. */
export function currentLike(p: Period, today: string): Period {
  if (p.from === p.to) return { from: today, to: today };
  if (isWholeYear(p)) return thisYear(today);
  if (daysBetween(p.from, p.to) === 6) return thisWeek(today);
  return thisMonth(today);
}

type Reader = [RegExp, (m: RegExpMatchArray, today: string) => Period];

const monthIndex = (name: string) =>
  MONTHS.findIndex((m) => m.startsWith(name.slice(0, 3))) + 1;

/** A month without a year means the latest one that has started. */
function namedMonth(name: string, year: string | undefined, today: string) {
  const month = monthIndex(name);
  const y = year
    ? Number(year)
    : month > monthOf(today)
      ? yearOf(today) - 1
      : yearOf(today);
  return monthPeriod(y, month);
}

const READERS: Reader[] = [
  [
    /\b(?:in |over |during |for )?(?:the )?(?:last|past|previous) (\d{1,3}) (day|week|month|year)s?\b/,
    (m, today) => {
      const n = Math.max(1, Number(m[1]));
      if (m[2] === "day") return { from: addDays(today, 1 - n), to: today };
      if (m[2] === "week") return { from: addDays(today, 1 - n * 7), to: today };
      const months = m[2] === "year" ? n * 12 : n;
      return { from: thisMonth(today, 1 - months).from, to: today };
    },
  ],
  [/\btoday\b/, (_, t) => ({ from: t, to: t })],
  [
    /\byesterday\b/,
    (_, t) => ({ from: addDays(t, -1), to: addDays(t, -1) }),
  ],
  [/\b(?:this|current) week\b/, (_, t) => thisWeek(t)],
  [/\b(?:last|previous) week\b/, (_, t) => thisWeek(t, -1)],
  [/\b(?:this|current) month\b/, (_, t) => thisMonth(t)],
  [/\b(?:last|previous) month\b/, (_, t) => thisMonth(t, -1)],
  [/\b(?:this|current) year\b/, (_, t) => thisYear(t)],
  [/\b(?:last|previous) year\b/, (_, t) => thisYear(t, -1)],
  [
    new RegExp(
      `\\b(?:on )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH_PATTERN}|may)\\b(?: (20\\d\\d))?`
    ),
    (m, today) => {
      const month = monthIndex(m[2]);
      const make = (y: number) => `${y}-${pad(month)}-${pad(Number(m[1]))}`;
      let day = make(m[3] ? Number(m[3]) : yearOf(today));
      if (!m[3] && day > today) day = make(yearOf(today) - 1);
      return { from: day, to: day };
    },
  ],
  [
    new RegExp(
      `\\b(?:in |for |of |during )?(?:last )?(${MONTH_PATTERN})\\b(?: (20\\d\\d))?`
    ),
    (m, today) => namedMonth(m[1], m[2], today),
  ],
  // "may" is also an ordinary word, so it needs "in May" or "May 2026"
  [
    /\b(?:in|for|of|during) may\b(?: (20\d\d))?|\bmay (20\d\d)\b/,
    (m, today) => namedMonth("may", m[1] || m[2], today),
  ],
  [
    /\b(?:in|for|of|during) (20\d\d)\b/,
    (m) => ({ from: `${m[1]}-01-01`, to: `${m[1]}-12-31` }),
  ],
];

/** Finds the periods named in a question and returns the words that are left. */
export function readPeriods(
  text: string,
  today: string
): { periods: Period[]; rest: string } {
  const found: Array<{ at: number; period: Period }> = [];
  let rest = text;
  for (const [pattern, read] of READERS) {
    for (let match = rest.match(pattern); match; match = rest.match(pattern)) {
      const at = match.index ?? 0;
      const period = read(match, today);
      if (isIsoDay(period.from) && isIsoDay(period.to)) {
        found.push({ at, period });
      }
      // Same length, so positions of later matches stay right
      rest =
        rest.slice(0, at) +
        " ".repeat(match[0].length) +
        rest.slice(at + match[0].length);
    }
  }
  return {
    periods: found.sort((a, b) => a.at - b.at).map((f) => f.period),
    rest: rest.replace(/\s+/g, " ").trim(),
  };
}
