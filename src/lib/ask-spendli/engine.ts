import type { Expense, MarketRequest } from "@/types/database";
import {
  buildItemHistory,
  describeList,
  parseTypedItem,
  sameItem,
  summarizeItems,
  toNewItem,
} from "@/lib/market-list";
import { groupPriceBookEntries, normalizePriceUnit } from "@/lib/price-memory-utils";
import { findBudgetForSpend, toSpendCategory } from "@/lib/spend-categories";
import {
  addDays,
  currentLike,
  daysBetween,
  describePeriod,
  monthPeriod,
  periodBefore,
  samePeriod,
  shortDay,
  thisMonth,
  untilToday,
} from "@/lib/ask-spendli/periods";
import {
  categoryOf,
  firstName,
  getBudgets,
  getChanges,
  getDueBills,
  getSubject,
  groupTotals,
  guessMonthEnd,
  inPeriod,
  isMixedBill,
  joinNames,
  money,
  pickSpends,
  plural,
  shared,
  sum,
  titleOf,
  toBars,
  toRow,
  whenDue,
} from "@/lib/ask-spendli/facts";
import { findJar, singular, type Subject } from "@/lib/ask-spendli/subject";
import {
  EMPTY_QUERY,
  type AskAnswer,
  type AskBlock,
  type AskData,
  type AskFact,
  type AskPage,
  type AskQuery,
  type Period,
} from "@/lib/ask-spendli/types";

/** Works out every answer with plain sums. AI never calculates anything. */

type Answer = (q: AskQuery, data: AskData) => AskAnswer;

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
const PAGE_NAMES: Record<AskPage, string> = {
  home: "Home",
  add: "Add Spend",
  forecast: "Upcoming Bills",
  jars: "Monthly Budgets",
  vendors: "Monthly Payments",
  udhaar: "Udhaar",
  shopping: "Shopping List",
  market: "Bring Home",
  reports: "Month Wise Summary",
  family: "Family",
  profile: "My Profile",
};

const link = (page: AskPage): AskBlock => ({
  type: "link",
  label: `Open ${PAGE_NAMES[page]}`,
  page,
});

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const say = (
  text: string,
  blocks: AskBlock[] = [],
  followUps: string[] = [],
  note?: string
): AskAnswer => ({ text, blocks, followUps: followUps.slice(0, 3), note });

/** "You", "Asha" or "Your family" */
const who = (q: AskQuery, data: AskData) =>
  !q.memberId
    ? "Your family"
    : q.memberId === data.me.id
      ? "You"
      : firstName(data, q.memberId);

/** Budgets keep their name, items are written as in a sentence */
const inSentence = (subject: Subject) =>
  subject.wide ? subject.label : subject.label.toLowerCase();

const onWhat = (q: AskQuery, data: AskData) => {
  const subject = getSubject(q, data);
  return `${subject ? ` on ${inSentence(subject)}` : ""}${
    q.payment ? ` by ${q.payment === "cash" ? "cash" : "bank or UPI"}` : ""
  }`;
};

/** Small print about what was counted */
function countedNote(q: AskQuery, data: AskData, rows: Expense[]) {
  if (q.memberId !== data.me.id) return undefined;
  const own = rows.filter((e) => e.is_private);
  return own.length
    ? `Includes ${money(sum(own))} of your private spends. Only you can see this.`
    : undefined;
}

function spendsBlock(title: string, rows: Expense[], data: AskData): AskBlock {
  return {
    type: "spends",
    title,
    total: rows.length,
    rows: rows.slice(0, 50).map(toRow(data)),
  };
}

const thisYear = (data: AskData): Period => ({
  from: `${data.today.slice(0, 4)}-01-01`,
  to: `${data.today.slice(0, 4)}-12-31`,
});

/** When nothing is found, says so and looks at the whole year as well. */
function nothingFound(q: AskQuery, data: AskData, period: Period): AskAnswer {
  const subject = getSubject(q, data);
  const when = describePeriod(period, data.today);
  const start = `No spends${onWhat(q, data)} found ${when}${
    q.memberId ? ` for ${who(q, data) === "You" ? "you" : who(q, data)}` : ""
  }.`;
  const year = thisYear(data);
  const wider = !subject || samePeriod(period, year)
    ? []
    : pickSpends(q, data, year, subject);
  if (!wider.length) {
    return say(
      `${start} ${
        subject
          ? "Try another word, or check how it was written when it was added."
          : "Add a spend and it will show up here."
      }`,
      [link("add")],
      ["Show our latest spends", "What can you do?"]
    );
  }
  return say(
    `${start} This year so far it is ${money(sum(wider))} across ${plural(
      wider.length,
      "spend"
    )}.`,
    [spendsBlock("This year", wider, data)],
    [
      `When did we last buy ${subject?.label.toLowerCase() ?? "milk"}?`,
      "How much did we spend this month?",
    ]
  );
}

const spend: Answer = (q, data) => {
  const { today } = data;
  const subject = getSubject(q, data);
  const average = q.measure === "average";
  const period =
    q.period ??
    (average
      ? { from: thisMonth(today, -3).from, to: thisMonth(today, -1).to }
      : thisMonth(today));
  const rows = pickSpends(q, data, period, subject);
  if (!rows.length) return nothingFound({ ...q }, data, period);

  const total = sum(rows);
  const when = describePeriod(period, today);
  const name = subject?.label.toLowerCase();
  const mixed = subject && !subject.wide ? rows.filter(isMixedBill) : [];
  const notes = [
    countedNote(q, data, rows),
    mixed.length
      ? `${money(sum(mixed))} of this is from Bring Home bills that had other items too.`
      : undefined,
  ].filter(Boolean);
  const note = notes.join(" ") || undefined;

  if (average) {
    const covered = untilToday(period, today);
    // Months before the first spend would pull the average down
    const first = data.expenses[data.expenses.length - 1].expense_date;
    const from = first > covered.from ? first : covered.from;
    const days = daysBetween(from, covered.to) + 1;
    const facts: AskFact[] = [
      { label: "Each time", value: money(total / rows.length) },
      { label: "Each day", value: money(total / days) },
    ];
    const months = new Set(rows.map((e) => e.expense_date.slice(0, 7))).size;
    if (days > 45) {
      facts.push({ label: "Each month", value: money((total / days) * 30.4) });
    }
    return say(
      days > 45
        ? `${who(q, data)} usually ${q.memberId === data.me.id ? "spend" : "spends"} about ${money(
            (total / days) * 30.4
          )} a month${onWhat(q, data)}.`
        : `${who(q, data)} spent about ${money(total / days)} a day${onWhat(q, data)} ${when}.`,
      [{ type: "facts", rows: facts }],
      [
        name
          ? `Show monthly spending on ${name}`
          : "Show our monthly spending",
        name ? `When did we last buy ${name}?` : "What will we spend by month end?",
      ],
      [note, `Worked out from ${plural(rows.length, "spend")} in ${plural(months, "month")}.`]
        .filter(Boolean)
        .join(" ")
    );
  }

  if (q.measure === "count") {
    return say(
      `${who(q, data)} spent${onWhat(q, data)} ${plural(
        rows.length,
        "time"
      )} ${when}, ${money(total)} in all.`,
      [spendsBlock("Each one", rows, data)],
      name
        ? [`When did we last buy ${name}?`, `How much did we spend on ${name} this year?`]
        : ["What were our biggest spends?", "Which category costs us the most?"],
      note
    );
  }

  const blocks: AskBlock[] = [];
  if (!subject || subject.wide) {
    const groups = subject
      ? groupTotals(rows, titleOf).slice(0, 6)
      : groupTotals(rows, categoryOf);
    if (groups.length > 1) {
      blocks.push({ type: "bars", title: "Where it went", rows: toBars(groups, total) });
    }
  }
  blocks.push(spendsBlock("The spends", rows, data));

  const followUps = name
    ? [
        "And last month?",
        `Show monthly spending on ${name}`,
        subject?.wide
          ? `What were our biggest spends on ${name}?`
          : `When did we last buy ${name}?`,
      ]
    : [
        "Is it higher than last month?",
        q.memberId ? "What were our biggest spends?" : "Who spent the most?",
        "How much is left in the family budget?",
      ];
  return say(
    `${who(q, data)} spent ${money(total)}${onWhat(q, data)} ${when}${
      rows.length > 1 ? `, across ${rows.length} spends` : ""
    }.`,
    blocks,
    q.period && name ? followUps.slice(1) : followUps,
    note
  );
};

const list: Answer = (q, data) => {
  const subject = getSubject(q, data);
  const rows = pickSpends(q, data, q.period, subject);
  if (!rows.length) {
    return nothingFound(q, data, q.period ?? thisYear(data));
  }
  const when = q.period ? ` ${describePeriod(q.period, data.today)}` : "";
  return say(
    q.period
      ? `${plural(rows.length, "spend")}${onWhat(q, data)}${when}, ${money(sum(rows))} in all.`
      : `Here are the latest spends${onWhat(q, data)}.`,
    [spendsBlock(q.period ? "Newest first" : "Latest", rows, data)],
    ["What were our biggest spends?", "Who spent the most?"],
    countedNote(q, data, rows)
  );
};

const biggest: Answer = (q, data) => {
  const subject = getSubject(q, data);
  const period = q.period ?? thisMonth(data.today);
  const rows = pickSpends(q, data, period, subject).sort(
    (a, b) => Number(b.amount) - Number(a.amount)
  );
  if (!rows.length) return nothingFound(q, data, period);
  const top = rows[0];
  return say(
    `The biggest spend${onWhat(q, data)} ${describePeriod(period, data.today)} was ${money(
      Number(top.amount)
    )} for ${titleOf(top)}, on ${shortDay(top.expense_date, data.today)}.`,
    [spendsBlock("Biggest first", rows.slice(0, 10), data)],
    ["Which category costs us the most?", "How can we save money?"],
    countedNote(q, data, rows)
  );
};

const breakdown: Answer = (q, data) => {
  const { today } = data;
  const subject = getSubject(q, data);
  const by = q.groupBy || "category";
  const period =
    q.period ??
    (by === "month"
      ? { from: thisMonth(today, -5).from, to: thisMonth(today).to }
      : by === "weekday"
        ? { from: addDays(today, -89), to: today }
        : thisMonth(today));
  const rows = pickSpends(q, data, period, subject);
  if (!rows.length) return nothingFound(q, data, period);
  const total = sum(rows);
  const when = describePeriod(period, today);
  const note = countedNote(q, data, rows);

  if (by === "month") {
    const bars = [];
    let month = monthPeriod(+period.from.slice(0, 4), +period.from.slice(5, 7));
    const last = untilToday(period, today).to;
    while (month.from <= last) {
      bars.push({
        label: `${MONTH_NAMES[+month.from.slice(5, 7) - 1]}${
          month.from.slice(0, 4) === today.slice(0, 4) ? "" : ` ${month.from.slice(0, 4)}`
        }`,
        amount: sum(rows.filter((e) => inPeriod(e, month))),
        hint: samePeriod(month, thisMonth(today)) ? "so far" : undefined,
      });
      month = monthPeriod(+month.from.slice(0, 4), +month.from.slice(5, 7) + 1);
    }
    while (bars.length > 1 && bars[0].amount === 0) bars.shift();
    const high = [...bars].sort((a, b) => b.amount - a.amount)[0];
    return say(
      `${who(q, data)} spent ${money(total)}${onWhat(q, data)} over ${plural(
        bars.length,
        "month"
      )}. The highest was ${high.label}, with ${money(high.amount)}.`,
      [{ type: "bars", title: "Month by month", rows: bars }],
      ["Is this month higher than last month?", "What will we spend by month end?"],
      note
    );
  }

  if (by === "weekday") {
    const groups = groupTotals(
      rows,
      (e) => WEEKDAYS[new Date(`${e.expense_date}T12:00:00Z`).getUTCDay()]
    );
    return say(
      `${who(q, data)} ${q.memberId === data.me.id ? "spend" : "spends"} the most${onWhat(q, data)} on ${groups[0].key}s: ${money(
        groups[0].amount
      )} ${q.period ? when : "in the last 90 days"}.`,
      [{ type: "bars", title: "By day of the week", rows: toBars(groups, total) }],
      ["What were our biggest spends?", "How can we save money?"],
      note
    );
  }

  if (by === "member") {
    const groups = groupTotals(rows, (e) => firstName(data, e.user_id));
    return say(
      groups.length === 1
        ? `Only ${groups[0].key} added spends${onWhat(q, data)} ${when}: ${money(total)}.`
        : `${groups[0].key} spent the most${onWhat(q, data)} ${when}: ${money(
            groups[0].amount
          )} of ${money(total)}.`,
      [{ type: "bars", title: "By person", rows: toBars(groups, total) }],
      ["How much did I spend this month?", "Which category costs us the most?"],
      q.memberId ? note : "Private spends are not counted here."
    );
  }

  if (by === "payment") {
    const groups = groupTotals(rows, (e) =>
      e.payment_method === "cash" ? "Cash" : "Bank or UPI"
    );
    return say(
      `${who(q, data)} paid mostly by ${
        groups[0].key === "Cash" ? "cash" : "bank or UPI"
      }${subject ? ` for ${inSentence(subject)}` : ""} ${when}: ${money(
        groups[0].amount
      )} of ${money(total)}.`,
      [{ type: "bars", title: "How it was paid", rows: toBars(groups, total) }],
      ["How much money do we have?", "What were our biggest spends?"],
      note
    );
  }

  const groups = groupTotals(rows, subject ? titleOf : categoryOf);
  return say(
    `${groups[0].key} cost the most ${when}: ${money(groups[0].amount)} of ${money(
      total
    )}${onWhat(q, data)}.`,
    [{ type: "bars", title: "Highest first", rows: toBars(groups.slice(0, 10), total) }],
    [
      subject ? "Which category costs us the most?" : "Which category grew the most?",
      "What were our biggest spends?",
      "How can we save money?",
    ],
    note
  );
};

const isFullMonth = (p: Period) =>
  samePeriod(p, monthPeriod(+p.from.slice(0, 4), +p.from.slice(5, 7)));

/** The whole period before, also while the current one is still running */
const fullPeriodBefore = (p: Period, today: string) =>
  periodBefore(p, today < p.from ? today : p.to);

const compare: Answer = (q, data) => {
  const { today } = data;
  const subject = getSubject(q, data);
  const period =
    q.period ??
    (q.compareWith ? currentLike(q.compareWith, today) : thisMonth(today));
  const running = period.from <= today && period.to > today;
  let before = q.compareWith ?? periodBefore(period, today);
  const fullBefore = before;
  // Half a month is never compared with a full one
  const sameDays =
    running &&
    before.to < period.from &&
    Math.abs(
      daysBetween(before.from, before.to) - daysBetween(period.from, period.to)
    ) <= 3;
  if (sameDays) {
    const to = addDays(before.from, daysBetween(period.from, today));
    before = { from: before.from, to: to < before.to ? to : before.to };
  }
  const now = untilToday(period, today);

  const rows = pickSpends(q, data, now, subject);
  const old = pickSpends(q, data, before, subject);
  const a = sum(rows);
  const b = sum(old);
  const nameNow = describePeriod(period, today).replace(/^in /, "");
  const trimmed = sameDays || (running && !q.compareWith);
  const nameBefore = `${trimmed ? "the same days of " : ""}${describePeriod(
    q.compareWith ?? (trimmed ? fullPeriodBefore(period, today) : fullBefore),
    today
  ).replace(/^in /, "")}`;
  if (!rows.length && !old.length) return nothingFound(q, data, period);
  if (!old.length) {
    return say(
      `${who(q, data)} spent ${money(a)}${onWhat(q, data)} ${describePeriod(period, today)}. Nothing was saved for ${nameBefore}, so there is nothing to compare with yet.`,
      [],
      ["Show our monthly spending", "Which category costs us the most?"]
    );
  }

  const changes = getChanges(rows, old).filter((c) => Math.abs(c.change) >= 1);
  const up = changes[0]?.change > 0 ? changes[0] : null;
  const down = [...changes].sort((x, y) => x.change - y.change)[0];
  const diff = a - b;
  const reason = subject
    ? ""
    : diff > 0 && up
      ? ` ${up.name} went up the most, by ${money(up.change)}.`
      : diff < 0 && down?.change < 0
        ? ` ${down.name} came down the most, by ${money(-down.change)}.${
            up ? ` ${up.name} went up by ${money(up.change)}.` : ""
          }`
        : "";
  const blocks: AskBlock[] = [
    {
      type: "bars",
      title: "Side by side",
      rows: [
        { label: capital(nameNow), amount: a, hint: running ? "so far" : undefined },
        { label: capital(nameBefore), amount: b },
      ],
    },
  ];
  if (!subject && changes.length) {
    blocks.push({
      type: "facts",
      rows: [...changes]
        .sort((x, y) => Math.abs(y.change) - Math.abs(x.change))
        .slice(0, 6)
        .map((c) => ({
          label: c.name,
          value: `${money(Math.abs(c.change))} ${c.change > 0 ? "more" : "less"}`,
          tone: c.change > 0 ? ("warn" as const) : ("good" as const),
        })),
    });
  }
  return say(
    Math.abs(diff) < 1
      ? `Spending${onWhat(q, data)} is the same: ${money(a)}.`
      : `${capital(nameNow)}${running ? " so far" : ""}, ${
          q.memberId === data.me.id
            ? "you"
            : q.memberId
              ? who(q, data)
              : "your family"
        } spent ${money(a)}${onWhat(q, data)}. That is ${money(Math.abs(diff))} ${
          diff > 0 ? "more" : "less"
        } than ${nameBefore} (${money(b)}).${reason}`,
    blocks,
    [
      "What were our biggest spends?",
      "How can we save money?",
      "Show our monthly spending",
    ],
    countedNote(q, data, rows)
  );
};

const lastTime: Answer = (q, data) => {
  const subject = getSubject(q, data);
  const rows = pickSpends(q, data, q.period, subject);
  if (!rows.length) return nothingFound(q, data, q.period ?? thisYear(data));
  const latest = rows[0];
  const ago = daysBetween(latest.expense_date, data.today);
  const days = [...new Set(rows.map((e) => e.expense_date))];
  const gap =
    days.length >= 3
      ? Math.round(daysBetween(days[days.length - 1], days[0]) / (days.length - 1))
      : 0;
  const person = toRow(data)(latest).who;
  return say(
    `${subject ? `The last spend on ${inSentence(subject)}` : "The latest spend"} was ${
      ago === 0
        ? "today"
        : ago === 1
          ? "yesterday"
          : ago > 0
            ? `${ago} days ago, on ${shortDay(latest.expense_date, data.today)}`
            : `on ${shortDay(latest.expense_date, data.today)}`
    }: ${money(Number(latest.amount))} by ${person === "You" ? "you" : person}.${
      subject && gap > 1 ? ` It is usually every ${gap} days or so.` : ""
    }`,
    [spendsBlock("Last few", rows.slice(0, 5), data)],
    subject
      ? [
          `How much did we spend on ${subject.label.toLowerCase()} this year?`,
          `What is the best price for ${subject.label.toLowerCase()}?`,
        ]
      : ["How much did we spend today?", "How much did we spend this week?"]
  );
};

const budget: Answer = (q, data) => {
  const { today } = data;
  const month =
    q.period && isFullMonth(q.period) ? q.period : thisMonth(today);
  const isNow = samePeriod(month, thisMonth(today));
  const when = describePeriod(month, today);
  const budgets = getBudgets(data, month);

  if (q.subject) {
    const jar = findJar(q.subject, data.jars);
    const use = budgets.find((b) => b.id === jar?.id);
    if (!use) {
      return say(
        `There is no budget for "${q.subject}". ${
          budgets.length
            ? `Your budgets are ${joinNames(budgets.map((b) => b.name))}.`
            : "You have not made any budgets yet."
        }`,
        [link("jars")],
        ["How much is left in the family budget?"]
      );
    }
    if (use.limit <= 0) {
      return say(
        `${money(use.spent)} was spent from ${use.name} ${when}. It has no monthly limit yet.`,
        [link("jars")],
        []
      );
    }
    return say(
      use.left >= 0
        ? `${money(use.left)} ${isNow ? "is" : "was"} left in ${use.name}${
            isNow ? " for this month" : ` ${when}`
          }. ${money(use.spent)} of ${money(use.limit)} ${isNow ? "is" : "was"} used.`
        : `${use.name} ${isNow ? "is" : "was"} over by ${money(-use.left)} ${when}. ${money(
            use.spent
          )} was spent against a limit of ${money(use.limit)}.`,
      [
        {
          type: "facts",
          rows: [
            { label: "Limit", value: money(use.limit) },
            { label: "Used", value: `${money(use.spent)} (${use.percent}%)` },
            {
              label: use.left >= 0 ? "Left" : "Over by",
              value: money(Math.abs(use.left)),
              tone: use.percent > 85 ? "warn" : "good",
            },
          ],
        },
      ],
      [
        `What were our biggest spends on ${use.name.toLowerCase()}?`,
        "Which budget is almost used up?",
      ]
    );
  }

  const limit = Number(data.household.monthly_budget_limit || 0);
  const spent = sum(shared(data, month));
  const left = limit - spent;
  const full = budgets.filter((b) => b.limit > 0 && b.percent > 85);
  const gone = full.filter((b) => b.left < 0).slice(0, 3);
  const near = full.filter((b) => b.left >= 0).slice(0, 3);
  const listUse = (some: typeof full) =>
    joinNames(some.map((b) => `${b.name} (${b.percent}%)`));
  const daysLeft = daysBetween(today, month.to) + 1;
  const main =
    limit <= 0
      ? `Your family has spent ${money(spent)} ${when}. No monthly family budget is set yet.`
      : left >= 0
        ? `${money(left)} ${isNow ? "is" : "was"} left in the family budget ${when}, from ${money(limit)}.${
            isNow ? ` That is about ${money(Math.floor(left / daysLeft))} a day.` : ""
          }`
        : `The family budget ${isNow ? "is" : "was"} over by ${money(-left)} ${when}.`;
  const fullText = full.length
    ? `${gone.length ? ` ${listUse(gone)} ${gone.length === 1 ? "is" : "are"} over the limit.` : ""}${
        near.length ? ` ${listUse(near)} ${near.length === 1 ? "is" : "are"} almost used up.` : ""
      }`
    : budgets.some((b) => b.limit > 0)
      ? " None of the budgets is close to its limit."
      : "";
  const withLimit = budgets.filter((b) => b.limit > 0);
  return say(
    `${main}${fullText}`,
    [
      ...(withLimit.length
        ? [
            {
              type: "bars" as const,
              title: "Used from each budget",
              rows: withLimit.map((b) => ({
                label: b.name,
                amount: b.spent,
                hint: `${b.percent}%`,
                tone: b.percent > 85 ? ("warn" as const) : undefined,
              })),
            },
          ]
        : []),
      link("jars"),
    ],
    ["What will we spend by month end?", "Which bills are coming up?", "How can we save money?"]
  );
};

const forecast: Answer = (_, data) => {
  const guess = guessMonthEnd(data);
  if (guess.spent === 0 && guess.everyday === 0 && guess.bills === 0) {
    return say(
      "There are no spends to guess from yet. Add a few days of spends and ask again.",
      [link("add")]
    );
  }
  const limit = Number(data.household.monthly_budget_limit || 0);
  const over = guess.total - limit;
  return say(
    `By month end you may reach about ${money(guess.total)}.${
      limit > 0
        ? over > 0
          ? ` That is ${money(over)} over the family budget of ${money(limit)}.`
          : ` That is within the family budget of ${money(limit)}, with ${money(-over)} to spare.`
        : ""
    }`,
    [
      {
        type: "facts",
        rows: [
          { label: "Spent so far", value: money(guess.spent) },
          {
            label: `Usual daily spends, ${plural(guess.daysLeft, "day")} left`,
            value: money(guess.everyday),
          },
          { label: "Bills still to pay", value: money(guess.bills) },
          ...(limit > 0
            ? [
                {
                  label: over > 0 ? "Over the budget by" : "Left at month end",
                  value: money(Math.abs(over)),
                  tone: over > 0 ? ("warn" as const) : ("good" as const),
                },
              ]
            : []),
        ],
      },
    ],
    ["Which bills are coming up?", "How can we save money?", "Can we afford ₹2,000?"],
    guess.isEarly
      ? "This is a rough guess. The month has just started, so it can change a lot."
      : "This is a rough guess from your last 30 days."
  );
};

const afford: Answer = (q, data) => {
  if (q.amount <= 0) {
    return say(
      "Tell me the price too, and I will check it against your budget and balance.",
      [],
      ["Can we afford ₹2,000?", "Can we afford ₹5,000?", "How much is left in the family budget?"]
    );
  }
  const guess = guessMonthEnd(data);
  const limit = Number(data.household.monthly_budget_limit || 0);
  const cash = Number(data.household.cash_in_hand_balance || 0);
  const bank = Number(data.household.bank_balance || 0);
  const free = limit - guess.total;
  const balance = cash + bank;
  const enoughMoney = balance >= q.amount + guess.bills;
  const fitsBudget = limit > 0 && free >= q.amount;
  const price = money(q.amount);
  const text = !enoughMoney
    ? `Better to wait. After the bills still to pay, your cash and bank balance would not cover ${price}.`
    : limit <= 0
      ? `You have enough money for ${price}. No family budget is set, so I can only check your balance.`
      : fitsBudget
        ? `Yes, ${price} should fit. You may still have about ${money(
            free - q.amount
          )} of the family budget left at month end.`
        : free > 0
          ? `You have the money for ${price}, but it would take you about ${money(
              q.amount - free
            )} over the family budget this month.`
          : `You have the money for ${price}, but the family budget is likely to be over already this month. Next month may be better.`;
  return say(
    text,
    [
      {
        type: "facts",
        rows: [
          { label: "Cash and bank together", value: money(balance) },
          { label: "Bills still to pay this month", value: money(guess.bills) },
          ...(limit > 0
            ? [
                {
                  label: free >= 0 ? "Budget likely to be free" : "Budget likely over by",
                  value: money(Math.abs(free)),
                  tone: fitsBudget ? ("good" as const) : ("warn" as const),
                },
              ]
            : []),
        ],
      },
    ],
    ["What will we spend by month end?", "Which bills are coming up?", "How are our savings goals?"],
    "This is a rough guess. The choice is yours."
  );
};

const savings: Answer = (q, data) => {
  const { today, goals, household } = data;
  const word = singular(q.subject);
  const goal = word
    ? goals.find((g) => singular(g.title).includes(word) || word.includes(singular(g.title)))
    : undefined;
  if (goal) {
    const target = Number(goal.target_amount || 0);
    const saved = Number(goal.saved_amount || 0);
    const left = Math.max(0, target - saved);
    const months = Math.max(1, Math.round(daysBetween(today, goal.target_date) / 30.4));
    return say(
      left === 0
        ? `${goal.title} is complete. You saved ${money(saved)}.`
        : `${goal.title} has ${money(saved)} of ${money(target)}. Save about ${money(
            Math.ceil(left / months)
          )} a month to reach it by ${shortDay(goal.target_date, today)}.`,
      [
        {
          type: "facts",
          rows: [
            { label: "Saved", value: money(saved), tone: "good" },
            { label: "Still needed", value: money(left) },
          ],
        },
        link("jars"),
      ],
      ["How much did we save in the last 3 months?", "How can we save money?"]
    );
  }

  const rainy = Number(household.rainy_day_savings || 0);
  const inGoals = goals.reduce((t, g) => t + Number(g.saved_amount || 0), 0);
  const limit = Number(household.monthly_budget_limit || 0);

  // Only full months count, the running month can still change
  const period = untilToday(
    q.period ?? { from: thisMonth(today, -3).from, to: thisMonth(today, -1).to },
    today
  );
  const months: Array<{ label: string; kept: number }> = [];
  let month = monthPeriod(+period.from.slice(0, 4), +period.from.slice(5, 7));
  while (month.from <= period.to) {
    const spent = sum(shared(data, month));
    if (month.to < today && spent > 0) {
      months.push({
        label: `${MONTH_NAMES[+month.from.slice(5, 7) - 1]} ${month.from.slice(0, 4)}`,
        kept: limit - spent,
      });
    }
    month = monthPeriod(+month.from.slice(0, 4), +month.from.slice(5, 7) + 1);
  }
  const kept = months.reduce((t, m) => t + m.kept, 0);
  const blocks: AskBlock[] = [
    {
      type: "facts",
      rows: [
        { label: "Emergency money", value: money(rainy) },
        ...goals.map((g) => ({
          label: g.title,
          value: `${money(Number(g.saved_amount || 0))} of ${money(Number(g.target_amount || 0))}`,
        })),
        ...(limit > 0
          ? months.map((m) => ({
              label: `${m.label}, ${m.kept >= 0 ? "under" : "over"} budget`,
              value: money(Math.abs(m.kept)),
              tone: m.kept >= 0 ? ("good" as const) : ("warn" as const),
            }))
          : []),
      ],
    },
    link("jars"),
  ];
  return say(
    `You have ${money(rainy + inGoals)} put aside: ${money(rainy)} in emergency money and ${money(
      inGoals
    )} in goals.${
      limit > 0 && months.length
        ? ` Over ${plural(months.length, "full month")}, your spending was ${money(
            Math.abs(kept)
          )} ${kept >= 0 ? "under" : "over"} your budget.`
        : ""
    }`,
    blocks,
    ["How can we save money?", "What will we spend by month end?"],
    limit > 0 && months.length
      ? "Past months are checked against today's family budget."
      : undefined
  );
};

const balance: Answer = (_, data) => {
  const cash = Number(data.household.cash_in_hand_balance || 0);
  const bank = Number(data.household.bank_balance || 0);
  const due = getDueBills(data).filter((b) => b.date <= thisMonth(data.today).to);
  const dueTotal = due.reduce((t, b) => t + b.amount, 0);
  return say(
    `You have ${money(cash + bank)}: ${money(cash)} in cash and ${money(bank)} in the bank.${
      dueTotal > 0 ? ` ${money(dueTotal)} of bills are still to pay this month.` : ""
    }`,
    [
      {
        type: "facts",
        rows: [
          { label: "Cash in hand", value: money(cash) },
          { label: "Bank", value: money(bank) },
          {
            label: "Emergency money (kept apart)",
            value: money(Number(data.household.rainy_day_savings || 0)),
          },
        ],
      },
    ],
    ["Which bills are coming up?", "Can we afford ₹2,000?", "Did we pay more by cash or UPI?"]
  );
};

const bills: Answer = (q, data) => {
  const { today } = data;
  const until =
    q.period && q.period.to >= today ? q.period.to : addDays(today, 45);
  const word = singular(q.subject).replace(/\b(bill|monthly|month)\b/g, "").trim();
  const matches = getDueBills(data).filter(
    (b) => !word || singular(b.title).includes(word)
  );
  const due = matches.filter((b) => b.date <= until);
  if (!due.length) {
    return say(
      word
        ? `No "${q.subject}" bill is waiting to be paid.`
        : "No bills are waiting to be paid.",
      [link("forecast")],
      word
        ? [`When did we last pay ${q.subject}?`, "Which bills are coming up?"]
        : ["Which helpers are not paid yet?", "How much did we spend on bills this month?"]
    );
  }
  const total = due.reduce((t, b) => t + b.amount, 0);
  const late = due.filter((b) => b.date < today);
  const next = due.find((b) => b.date >= today);
  return say(
    `${plural(due.length, "payment")} ${due.length === 1 ? "is" : "are"} coming up, ${money(
      total
    )} in all.${late.length ? ` ${joinNames(late.slice(0, 3).map((b) => b.title))} ${late.length === 1 ? "is" : "are"} late.` : ""}${
      next ? ` Next is ${next.title}, ${money(next.amount)}, due ${whenDue(next.date, today).replace(/^(\d)/, "on $1")}.` : ""
    }`,
    [
      {
        type: "facts",
        rows: due.slice(0, 15).map((b) => ({
          label: b.title,
          value: `${money(b.amount)}, ${whenDue(b.date, today)}`,
          tone: b.date < today ? ("warn" as const) : undefined,
        })),
      },
      link("forecast"),
    ],
    ["How much money do we have?", "What will we spend by month end?"],
    "Some amounts are guesses from earlier months."
  );
};

const helpers: Answer = (q, data) => {
  const word = singular(q.subject);
  const all = data.vendors.filter((v) => {
    const name = singular(v.name);
    return !word || name.includes(word) || word.includes(name);
  });
  if (!all.length) {
    return say(
      data.vendors.length
        ? `No helper or monthly payment is called "${q.subject}".`
        : "No helpers or monthly payments have been added yet.",
      [link("vendors")],
      ["Which bills are coming up?"]
    );
  }
  const unpaid = all.filter((v) => v.status === "unpaid");
  const total = unpaid.reduce((t, v) => t + Number(v.default_amount || 0), 0);
  return say(
    unpaid.length
      ? `${joinNames(unpaid.slice(0, 4).map((v) => v.name))}${
          unpaid.length > 4 ? ` and ${unpaid.length - 4} more` : ""
        } ${unpaid.length === 1 ? "is" : "are"} not paid yet, ${money(total)} in all.`
      : word
        ? `${joinNames(all.map((v) => v.name))} ${all.length === 1 ? "is" : "are"} already paid.`
        : "Everyone is paid. Nothing is pending.",
    [
      {
        type: "facts",
        rows: all.map((v) => ({
          label: v.name,
          value: `${money(Number(v.default_amount || 0))}, ${
            v.status === "paid"
              ? "paid"
              : whenDue(v.due_date, data.today).replace(/^(?!\d+ days? late)/, "due ")
          }`,
          tone: v.status === "paid" ? ("good" as const) : ("warn" as const),
        })),
      },
      link("vendors"),
    ],
    ["How much did we pay for home help this month?", "Which bills are coming up?"]
  );
};

const price: Answer = (q, data) => {
  const { today } = data;
  const word = singular(q.subject);
  const groups = groupPriceBookEntries(data.prices);
  const found = word
    ? groups.filter((g) => {
        const name = singular(g.itemName);
        return (
          ` ${name} `.includes(` ${word} `) || ` ${word} `.includes(` ${name} `)
        );
      })
    : groups;
  if (!found.length) {
    const rows = word ? pickSpends(q, data, null, getSubject(q, data)) : [];
    return rows.length
      ? say(
          `No price is remembered for ${q.subject} yet, but your last spend on it was ${money(
            Number(rows[0].amount)
          )} on ${shortDay(rows[0].expense_date, today)}.`,
          [spendsBlock("Last few", rows.slice(0, 5), data)],
          ["Which item prices do you remember?"]
        )
      : say(
          `No price is remembered${
            word ? ` for ${q.subject}` : ""
          } yet. Add the item and quantity with a spend, and I will remember it.`,
          [link("add")],
          ["Which item prices do you remember?"]
        );
  }

  const top = found[0];
  const name = capital(top.itemName);
  if (!word) {
    return say(
      `I remember prices for ${plural(found.length, "item")}. Ask about any one of them.`,
      [
        {
          type: "facts",
          rows: found.slice(0, 8).map((g) => ({
            label: `${capital(g.itemName)}, ${g.unitLabel}`,
            value: `Best ${money(g.bestPrice)}, last ${money(g.latestPrice)}`,
          })),
        },
      ],
      found.slice(0, 3).map((g) => `What is the best price for ${g.itemName}?`)
    );
  }

  const verdict =
    q.amount > 0
      ? q.amount <= top.bestPrice
        ? `Yes, ${money(q.amount)} is a very good price for ${name} (${top.unitLabel}). `
        : q.amount <= top.avgPrice * 1.05
          ? `${money(q.amount)} is a fair price for ${name} (${top.unitLabel}). `
          : `${money(q.amount)} is high for ${name} (${top.unitLabel}). `
      : "";
  return say(
    `${verdict}The best price you paid for ${name} (${top.unitLabel}) was ${money(top.bestPrice)}${
      top.bestStore ? ` (${top.bestStore})` : ""
    }, on ${shortDay(top.bestDate, today)}. Last time it was ${money(top.latestPrice)}.`,
    [
      {
        type: "facts",
        rows: found.slice(0, 5).flatMap((g) => [
          {
            label: `${capital(g.itemName)}, ${g.unitLabel}: best`,
            value: money(g.bestPrice),
            tone: "good" as const,
          },
          { label: "Usual", value: money(g.avgPrice) },
          { label: "Last time", value: money(g.latestPrice) },
        ]),
      },
    ],
    [
      `When did we last buy ${top.itemName}?`,
      `How much did we spend on ${top.itemName} this year?`,
    ],
    `From ${plural(top.count, "remembered price")}.`
  );
};

const stock: Answer = (q, data) => {
  const word = singular(q.subject);
  const items = data.pantry
    .filter((p) => !word || singular(p.item_name).includes(word))
    .sort((a, b) => a.next_expected_date.localeCompare(b.next_expected_date));
  if (!items.length) {
    return say(
      word
        ? `I do not know yet when ${q.subject} runs out. Buy it a few times through Spendli and I will learn.`
        : "I am still learning what your home uses. Add spends for rice, oil, atta or gas and I will remind you.",
      [],
      ["What do we need to buy?", "When did we last buy rice?"]
    );
  }
  const soon = items.filter((p) => daysBetween(data.today, p.next_expected_date) <= 7);
  return say(
    soon.length
      ? `${joinNames(soon.slice(0, 4).map((p) => p.item_name))} may run out within a week.`
      : `Nothing should run out this week. Next is ${items[0].item_name}, around ${shortDay(
          items[0].next_expected_date,
          data.today
        )}.`,
    [
      {
        type: "facts",
        rows: items.slice(0, 10).map((p) => {
          const days = daysBetween(data.today, p.next_expected_date);
          return {
            label: p.item_name,
            value:
              days <= 0 ? "May be finished" : `Around ${shortDay(p.next_expected_date, data.today)}`,
            tone: days <= 3 ? ("warn" as const) : undefined,
          };
        }),
      },
    ],
    [
      ...(soon.length
        ? [`Bring home ${joinNames(soon.slice(0, 3).map((p) => p.item_name.replace(/ \/.*/, "").toLowerCase()))}`]
        : []),
      "What do we need to buy?",
    ],
    "Guessed from how often you buy each item."
  );
};

const openLists = (data: AskData): MarketRequest[] =>
  data.marketRequests.filter((r) => r.status !== "completed");

const toBuy: Answer = (_, data) => {
  const lists = openLists(data).map((r) => ({
    request: r,
    items: (r.market_request_items ?? []).filter((i) => !i.is_bought),
  }));
  const bring = lists.flatMap((l) => l.items);
  const shopping = data.shopping.filter((s) => !s.is_checked);
  if (!bring.length && !shopping.length) {
    return say(
      "Nothing is waiting to be bought.",
      [link("market")],
      ["What is running out soon?", "What was our last market run?"]
    );
  }
  const parts = [
    bring.length ? `${plural(bring.length, "item")} to bring home` : "",
    shopping.length ? `${plural(shopping.length, "item")} on the shopping list` : "",
  ].filter(Boolean);
  return say(
    `You have ${joinNames(parts)}.`,
    [
      {
        type: "facts",
        rows: [
          ...bring.map((i) => ({ label: i.item_name, value: i.quantity_label })),
          ...shopping.map((s) => ({
            label: s.item_name,
            value: s.quantity_label || "Shopping list",
          })),
        ].slice(0, 20),
      },
      ...(bring.length ? [link("market")] : []),
      ...(shopping.length ? [link("shopping")] : []),
    ],
    ["What is running out soon?", "What was our last market run?"]
  );
};

const lastRun: Answer = (_, data) => {
  const done = data.marketRequests
    .filter((r) => r.status === "completed" && r.completed_at)
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  if (!done.length) {
    return say("No Bring Home list has been finished yet.", [link("market")], [
      "What do we need to buy?",
    ]);
  }
  const last = done[0];
  const day = new Date(Date.parse(last.completed_at ?? "") - data.utcOffset * 60_000)
    .toISOString()
    .slice(0, 10);
  const items = (last.market_request_items ?? []).filter((i) => i.is_bought);
  const before = done.slice(1, 6).filter((r) => Number(r.total_spent) > 0);
  const usual = before.length
    ? before.reduce((t, r) => t + Number(r.total_spent), 0) / before.length
    : 0;
  return say(
    `The last market run was ${describePeriod({ from: day, to: day }, data.today)}. It cost ${money(
      Number(last.total_spent || 0)
    )} for ${items.length ? summarizeItems(items, 3) : describeList(last).name}.${
      usual ? ` The ones before cost about ${money(usual)}.` : ""
    }`,
    [
      ...(items.length
        ? [
            {
              type: "facts" as const,
              rows: items.map((i) => ({ label: i.item_name, value: i.quantity_label })),
            },
          ]
        : []),
      link("market"),
    ],
    ["What do we need to buy?", "How much did we spend on groceries this month?"]
  );
};

/** Saving ideas, each one based on the family's own numbers. */
const tips: Answer = (_, data) => {
  const { today } = data;
  const month = thisMonth(today);
  const ideas: string[] = [];

  const over = getBudgets(data, month).filter((b) => b.limit > 0 && b.percent > 85);
  if (over[0]) {
    const b = over[0];
    ideas.push(
      b.left < 0
        ? `${b.name} is over its budget by ${money(-b.left)}. Try to hold it until next month.`
        : `${b.name} is ${b.percent}% used. Try to keep the rest of the month within ${money(b.left)}.`
    );
  }
  const changes = getChanges(
    shared(data, untilToday(month, today)),
    shared(data, periodBefore(month, today))
  );
  const up = changes.find((c) => c.change >= 200 && c.before > 0);
  if (up) {
    ideas.push(
      `${up.name} is ${money(up.change)} more than the same days last month. Check its biggest spends first.`
    );
  }
  const gap = groupPriceBookEntries(data.prices)
    .filter((g) => g.count > 1 && g.latestPrice - g.bestPrice >= 5)
    .sort((a, b) => b.latestPrice - b.bestPrice - (a.latestPrice - a.bestPrice))[0];
  if (gap) {
    ideas.push(
      `You last paid ${money(gap.latestPrice)} for ${gap.itemName} (${gap.unitLabel}). Your best price was ${money(
        gap.bestPrice
      )}${gap.bestStore ? ` (${gap.bestStore})` : ""}.`
    );
  }
  const plans = data.subscriptions.filter((s) => s.status === "active");
  if (plans.length) {
    const monthly = plans.reduce(
      (t, s) => t + Number(s.amount || 0) / (s.billing_cycle === "yearly" ? 12 : 1),
      0
    );
    ideas.push(
      `${plural(plans.length, "repeating payment")} cost about ${money(monthly)} a month. Stop any you no longer use.`
    );
  }
  const recent = { from: addDays(today, -29), to: today };
  const small = groupTotals(
    shared(data, recent).filter((e) => Number(e.amount) <= 300),
    titleOf
  ).find((g) => g.count >= 5);
  if (small) {
    ideas.push(
      `Small spends add up: ${small.key} came to ${money(small.amount)} over ${small.count} times in 30 days.`
    );
  }

  return say(
    ideas.length
      ? `Here ${ideas.length === 1 ? "is one idea" : `are ${ideas.length} ideas`} from your own spends:\n${ideas
          .map((i) => `• ${i}`)
          .join("\n")}`
      : "Your spending looks steady. Nothing stands out to cut down right now.",
    [],
    ["What were our biggest spends?", "Which category grew the most?", "Which bills are coming up?"]
  );
};

const overview: Answer = (_, data) => {
  const { today } = data;
  const month = thisMonth(today);
  const rows = shared(data, untilToday(month, today));
  const spent = sum(rows);
  const before = sum(shared(data, periodBefore(month, today)));
  const limit = Number(data.household.monthly_budget_limit || 0);
  const top = groupTotals(rows, categoryOf)[0];
  const due = getDueBills(data).filter((b) => b.date <= addDays(today, 7));
  const dueTotal = due.reduce((t, b) => t + b.amount, 0);
  const toBuyCount =
    openLists(data).flatMap((r) =>
      (r.market_request_items ?? []).filter((i) => !i.is_bought)
    ).length + data.shopping.filter((s) => !s.is_checked).length;
  const facts: AskFact[] = [
    { label: "Spent this month", value: money(spent) },
    ...(limit > 0
      ? [
          {
            label: spent <= limit ? "Left in the family budget" : "Over the family budget",
            value: money(Math.abs(limit - spent)),
            tone: spent > limit * 0.85 ? ("warn" as const) : ("good" as const),
          },
        ]
      : []),
    ...(top ? [{ label: "Highest category", value: `${top.key}, ${money(top.amount)}` }] : []),
    { label: "Bills in the next 7 days", value: due.length ? `${due.length}, ${money(dueTotal)}` : "None" },
    { label: "Things to buy", value: toBuyCount ? String(toBuyCount) : "None" },
  ];
  return say(
    spent === 0
      ? "No family spends have been added this month yet."
      : before > 0
        ? `Your family spent ${money(spent)} this month so far, ${money(
            Math.abs(spent - before)
          )} ${spent >= before ? "more" : "less"} than the same days last month.`
        : `Your family spent ${money(spent)} this month so far.`,
    [{ type: "facts", rows: facts }],
    ["What will we spend by month end?", "Which bills are coming up?", "How can we save money?"]
  );
};

const help: Answer = () =>
  say(
    "Ask me anything about your home money, or tell me to do something. For example:\n• How much did we spend on milk last month?\n• Who spent the most this week?\n• Can we afford ₹5,000?\n• Add 250 for vegetables, cash\n• Bring home milk 2 L and bread\n• Set groceries budget to 8000\nI always ask you before saving anything.",
    [],
    ["How are we doing this month?", "Which bills are coming up?", "How can we save money?"]
  );

const addSpend: Answer = (q, data) => {
  const { name, quantity } = parseTypedItem(q.subject);
  const asCategory = getSubject({ ...q, subject: name }, data);
  const jar = asCategory?.wide ? findJar(name, data.jars) : null;
  const category = toSpendCategory(name, "");
  const item = asCategory?.wide ? "" : capital(name);
  if (q.amount <= 0) {
    return say("How much was it? For example: add 250 for milk, cash.", [], []);
  }
  return say(
    q.memberId && q.memberId !== data.me.id
      ? "Please check this and tap Save. It will be saved under your name."
      : "Please check this and tap Save.",
    [
      {
        type: "action",
        action: {
          kind: "add_spend",
          amount: q.amount,
          item,
          quantity: quantity ? normalizePriceUnit(quantity) : "",
          category,
          jarId: jar?.id || findBudgetForSpend(category, item, data.jars),
          paymentMethod: q.payment,
          date:
            q.period && q.period.from <= data.today ? q.period.from : data.today,
          isPrivate: q.isPrivate,
        },
      },
    ],
    []
  );
};

const bringHome: Answer = (q, data) => {
  if (!q.items.length) {
    return say("What should be brought home? For example: bring home milk 2 L and bread.", [], [
      "What do we need to buy?",
    ]);
  }
  const history = buildItemHistory(data.marketRequests);
  const open = openLists(data)[0];
  const items = q.items.map((i) => toNewItem(
      i.name,
      history,
      i.quantity
        ? normalizePriceUnit(i.quantity.replace(/packet/i, "pack"))
        : undefined
    ));
  return say(
    "Please check this and tap the button to send it.",
    [
      {
        type: "action",
        action: {
          kind: "bring_home",
          items,
          requestId: open?.id ?? "",
          listName: open ? describeList(open).name : "",
          onList: items
            .map((i) => i.item_name)
            .filter((name) =>
              (open?.market_request_items ?? []).some(
                (i) => !i.is_bought && sameItem(i.item_name, name)
              )
            ),
        },
      },
    ],
    []
  );
};

const setBudget: Answer = (q, data) => {
  const jar = findJar(q.subject, data.jars);
  if (!jar || q.amount <= 0) {
    return say(
      data.jars.length
        ? `Which budget should I change? You have ${joinNames(
            data.jars.map((j) => j.name)
          )}. For example: set ${data.jars[0].name.toLowerCase()} budget to 5000.`
        : "You have no budgets yet. Make one in Monthly Budgets first.",
      [link("jars")],
      []
    );
  }
  const from = Number(jar.monthly_limit || 0);
  const to =
    q.amountIs === "more"
      ? from + q.amount
      : q.amountIs === "less"
        ? from - q.amount
        : q.amount;
  if (to <= 0) {
    return say(`${jar.name} is ${money(from)} now, so it cannot go down by ${money(q.amount)}.`, [
      link("jars"),
    ]);
  }
  return say("Please check this and tap Change.", [
    {
      type: "action",
      action: { kind: "set_budget", jarId: jar.id, jarName: jar.name, from, to },
    },
  ]);
};

const openPage: Answer = (q) => {
  const page = q.page || "home";
  return say(`Tap below to open ${PAGE_NAMES[page]}.`, [link(page)]);
};

const ANSWERS: Record<AskQuery["intent"], Answer> = {
  spend,
  list,
  biggest,
  breakdown,
  compare,
  last_time: lastTime,
  budget,
  forecast,
  afford,
  savings,
  balance,
  bills,
  helpers,
  price,
  stock,
  to_buy: toBuy,
  last_run: lastRun,
  tips,
  overview,
  help,
  // Used when AI is not available
  advice: () =>
    say(
      "I did not understand that one. I can answer questions about your spends, bills, budgets, savings and lists.",
      [],
      ["What can you do?", "How are we doing this month?", "How can we save money?"]
    ),
  add_spend: addSpend,
  bring_home: bringHome,
  set_budget: setBudget,
  open_page: openPage,
};

export function answerQuery(q: AskQuery, data: AskData): AskAnswer {
  return {
    ...ANSWERS[q.intent](q, data),
    hasPrivate:
      q.memberId === data.me.id && data.expenses.some((e) => e.is_private),
  };
}

/** Family totals for AI advice. Private spends are never part of these. */
export function buildAdviceFacts(data: AskData): string[] {
  const parts = [overview, forecast, budget, savings, bills, tips].map(
    (answer) => answer(EMPTY_QUERY, data)
  );
  const categories = groupTotals(
    shared(data, thisMonth(data.today)),
    categoryOf
  ).map((g) => `${g.key}: ${money(g.amount)} this month`);
  return [...parts.map((p) => p.text), ...categories];
}
