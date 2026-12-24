import type { BudgetJar, Profile } from "@/types/database";
import { parseTypedItem } from "@/lib/market-list";
import { readPeriods } from "@/lib/ask-spendli/periods";
import { findJar, resolveSubject, singular } from "@/lib/ask-spendli/subject";
import {
  EMPTY_QUERY,
  type AskIntent,
  type AskPage,
  type AskQuery,
} from "@/lib/ask-spendli/types";

/**
 * Understands everyday questions without AI, so they are answered at once and
 * also work when AI is not available. When `sure` is false, AI gets a try.
 */

export interface ParseContext {
  today: string;
  me: Profile;
  members: Profile[];
  jars: BudgetJar[];
  /** Other names the family uses: goals, helpers, bills and remembered items */
  names: string[];
  /** The question before this one, for "and last month?" */
  previous: AskQuery | null;
}

export interface ParseResult {
  query: AskQuery;
  sure: boolean;
}

const PAGES: Array<[RegExp, AskPage]> = [
  [/\b(upcoming bills?|forecast)\b/, "forecast"],
  [/\b(budgets?|jars?|goals?)\b/, "jars"],
  [/\b(helpers?|monthly pay(ments?)?|vendors?)\b/, "vendors"],
  [/\b(udhaa?r|khata|lent|borrowed)\b/, "udhaar"],
  [/\bbring home\b/, "market"],
  [/\bshopping list\b/, "shopping"],
  [/\b(past months?|month ?-?wise( summary)?|reports?|history)\b/, "reports"],
  [/\b(add spend|new spend|bill photo|scan)\b/, "add"],
  [/\b(family|members?|invite)\b/, "family"],
  [/\b(profile|settings?)\b/, "profile"],
  [/\bhome\b/, "home"],
];

// The first one that fits wins, so the order matters
const INTENTS: Array<[RegExp, AskIntent]> = [
  [/^(help|hi|hello|hey|namaste|thanks?|thank you)\b|what (all )?can (you|i) (do|ask)|how do you work/, "help"],
  [/\bafford\b|\bcan (we|i) (buy|spend|pay)\b|enough money|should (we|i) (buy|spend)/, "afford"],
  [/(how (can|do|to|could|should)|tips?|ways?|ideas?|where (can|could)|help us).*\b(sav|spend less|reduce|cut)|^(saving )?tips?$|\breduce\b|cut down|spend less|wast(e|ing)/, "tips"],
  [/\b(prices?|rates?)\b|cheap(er|est)|how much (is|are|does) .*cost/, "price"],
  [/\baverage\b|\bavg\b/, "spend"],
  [/when did|last time|last (bought|paid|buy)|how long (ago|since)/, "last_time"],
  [/last (market run|bring home|shopping trip|market trip)/, "last_run"],
  [/run(ning)? (out|low)|\brefill|finish(ing)? soon|\bstock\b/, "stock"],
  [/(on|in) (the|our|my) (\w+ )?list|to buy\b|need(ed)? to (buy|bring)|(what|anything).*(should|must|do) (we|i) (buy|bring|need)|pending items/, "to_buy"],
  [/who.*(not|un)\s?paid|unpaid|(have|has|is|are).*(been )?paid (yet|this month)|(yet|left|need|have|still) to pay|whom? (do|should) (we|i) pay/, "helpers"],
  [/\bdue\b|upcoming|coming up|repeat|recurring|pending bill|next bills?|subscriptions?/, "bills"],
  [/(within|stay|cross|exceed|go over|over).*budget|month end|end of (the |this )?month|by month|\bpredict|will (we|i) spend|expect to spend|on track/, "forecast"],
  [/\bsav(e|ed|ing|ings)\b|\bgoals?\b|rainy day|emergency/, "savings"],
  [/\bbalance\b|cash in hand|how much (cash|money|bank)? ?(do|have) (we|i)( have)?|(money|cash) (do we have|have we|is there)|in (the |our |my )?bank\b/, "balance"],
  [/\bleft\b|remain|\bbudgets?\b|\blimit\b|used up/, "budget"],
  [/compar|higher|lower|\b(more|less)\b.*\bthan\b|\bvs\b|versus|increas|decreas|(went|gone|going) (up|down)|\bgr[eo]w|differen|changed?\b/, "compare"],
  [/how are we doing|summary|summar|overview|overall|how is .*(going|month)|\bstatus\b|good (morning|evening)|give me an update/, "overview"],
  [/\bwho\b|each (person|member)|(by|per) (person|member)|(person|member)[ -]?wise/, "breakdown"],
  [/which (day|weekday)|what day|weekends?/, "breakdown"],
  [/cash (or|and|vs|versus) (bank|upi|online)|(bank|upi) (or|and|vs) cash|payment (type|method)|how (did|do) we pay/, "breakdown"],
  [/month(ly)?[ -](by|wise|on)[ -]?(month)?|each month|every month|monthly|\btrend\b|monthwise/, "breakdown"],
  [/items?\b.*\b(cost|most)|biggest|largest|highest|\btop \d|expensive|costliest/, "biggest"],
  [/which categor|where (did|does|do|is|has) .*(money|it all|all)|categor(y|ies)[ -]?wise|by categor|each categor|break ?down|(cost|costs) (us|me) the most|most (money )?on|top categor|spend the most/, "breakdown"],
  [/^(show|list|see|display|find)\b|which spends|what did (we|i|\w+) (buy|spend)/, "list"],
  [/spen[dt]|\bpaid\b|\bpay\b|\bcosts?\b|expens|\btotal\b|how (much|many|often)|average|\bbuy\b|\bbought\b/, "spend"],
];

const GROUPS: Array<[RegExp, AskQuery["groupBy"]]> = [
  [/\bwho\b|person|member/, "member"],
  [/\bday\b|weekday|weekend/, "weekday"],
  [/cash|upi|payment|how (did|do) we pay/, "payment"],
  [/month(ly)?[ -]|each month|every month|monthly|trend|monthwise/, "month"],
  [/./, "category"],
];

// Words that carry no meaning of their own here
const FILLER = new Set(
  `a an the and or of on in at for to from by with about is are was were be been am do does did has have had will would can could should shall
  we our us i my me mine you your they them it its this that these those there here what which when where who whom why how much many often
  spend spends spent spending expense expenses cost costs costed paid pay payment pays total totals money amount rupees rupee rs inr sum
  buy buys bought buying purchase purchased get got show list see display find tell give please kindly check all any some every each
  most more less than least high higher highest low lower biggest largest top big small up down go went gone going grow grew growing
  compare compared comparison difference different increase increased decrease decreased change changed vs versus per
  average avg usually normally times time once so far now till until ago yet still already just only also last next recent recently
  category categories wise breakdown item items thing things family house member members person people everyone whole
  month months week weeks day days year years monthly weekly daily today budget budgets limit left remaining remain used almost
  use up over under within stay stays track end let lets know want need going make made hi hello hey ok okay and what's whats
  latest remember money where cash upi bank online`
    .split(/\s+/)
    .filter(Boolean)
);

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/'s\b/g, "")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/\bpacket(s?)\b/g, "pack$1")
    .replace(/[?!"“”()]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const UNIT = "kg|gm?|grams?|l|ltrs?|litres?|ml|packs?|pcs?|dozen|strips?|bottles?";

/** "₹1,200", "1.5k", "2 lakh". Skips quantities such as "2 kg". */
export function readAmount(text: string): { amount: number; rest: string } {
  const pattern = new RegExp(
    `(?:₹|\\brs\\.?|\\binr)?\\s*(?<![\\d.])\\b(\\d+(?:\\.\\d{1,2})?)(?!\\.?\\d)\\s*(k|thousand|lakhs?|lacs?)?\\b(?!\\s*(?:${UNIT}|days?|weeks?|months?|years?|times)\\b)\\s*(?:rupees?|rs\\b|/-)?`
  );
  const match = text.match(pattern);
  if (!match) return { amount: 0, rest: text };
  const times = !match[2]
    ? 1
    : match[2].startsWith("k") || match[2].startsWith("t")
      ? 1_000
      : 100_000;
  return {
    amount: Math.round(Number(match[1]) * times * 100) / 100,
    rest: text.replace(match[0], " ").replace(/\s+/g, " ").trim(),
  };
}

function readPayment(text: string): {
  payment: AskQuery["payment"];
  rest: string;
} {
  const bank =
    /\b(?:(?:by|in|with|using|through|from|via) )?(?:upi|gpay|google pay|phonepe|paytm|bank|online|card|net banking)\b/;
  const cash = /\b(?:(?:by|in|with|using|from) )?cash\b/;
  const hasCash = cash.test(text);
  const hasBank = bank.test(text);
  if (hasCash === hasBank) return { payment: "", rest: text };
  return {
    payment: hasCash ? "cash" : "bank",
    rest: text.replace(hasCash ? cash : bank, " "),
  };
}

/** Splits "milk 2 L, bread and eggs" into items. */
export function readItems(text: string): AskQuery["items"] {
  return text
    .split(/,|\band\b|\bplus\b|\n|;/)
    .map((part) =>
      part
        .replace(/^\s*(some|a|an|the|also|please)\s+/, "")
        .replace(/\b(home|please|today|also)\s*$/, "")
        .trim()
    )
    .filter((part) => part.length > 1)
    .map((part) => {
      // Both "bread 2 packs" and "2 packs bread"
      const first = part.match(
        new RegExp(`^(\\d+(?:\\.\\d+)?\\s*(?:${UNIT}))\\s+(?:of\\s+)?(.+)$`)
      );
      if (first) return { name: first[2], quantity: first[1] };
      const { name, quantity } = parseTypedItem(part);
      return { name, quantity: quantity ?? "" };
    })
    .slice(0, 25);
}

function parseAction(text: string, ctx: ParseContext): AskQuery | null {
  const asksSomething = /^(how|what|which|when|why|who|where|did|do|is|are|can|will|show|list)\b/.test(
    text
  );

  const budget = text.match(
    /\b(?:set|change|make|update|increase|reduce|raise|lower)\b(.*)\b(?:budget|limit)\b(.*)/
  );
  if (budget && !asksSomething) {
    const { amount, rest } = readAmount(`${budget[1]} ${budget[2]}`);
    if (amount > 0) {
      const subject = rest
        .replace(/\b(the|my|our|for|of|to|as|by|monthly|a|is)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const isStep = /\bby\b/.test(text);
      return {
        ...EMPTY_QUERY,
        intent: "set_budget",
        amount,
        amountIs: !isStep
          ? "exact"
          : /\b(reduce|lower)\b/.test(text)
            ? "less"
            : "more",
        subject,
      };
    }
  }

  const bring =
    text.match(
      /^(?:please )?(?:add|put) (.+?) (?:to|in|on|into) (?:the |my |our |a )?(?:\w+ )?(?:list|bring home)\b/
    ) ??
    (asksSomething
      ? null
      : text.match(
          /^(?:please )?(?:(?:ask|tell) (?:\w+ ){1,3}to )?(?:bring(?: home)?|(?:we |i )?need(?: to (?:buy|bring))?|buy) (?!to |help|a tip|some tips)(.+)/
        ));
  if (bring) {
    const items = readItems(bring[1]);
    if (items.length) return { ...EMPTY_QUERY, intent: "bring_home", items };
  }

  const open = text.match(/^(?:open|go to|take me to)\b(.*)/);
  if (open) {
    const page = PAGES.find(([words]) => words.test(open[1]))?.[1];
    if (page) return { ...EMPTY_QUERY, intent: "open_page", page };
  }

  // Short entries such as "250 for milk" and "milk 60 cash"
  const short =
    text.match(/^(?:₹|rs\.? ?)?\d[\d.]* ?(?:rupees |rs )?(?:for|on) \S/) !== null ||
    (/^[a-z][a-z ]* (?:₹|rs\.? ?)?\d[\d.]*(?: (?:rupees|rs))?(?: (?:by |in )?(?:cash|upi|bank|card))?$/.test(
      text
    ) &&
      !/\b(top|last|past|previous|next|than|under|over)\b/.test(text) &&
      resolveSubject(text.replace(/\s(?:₹|rs\.? ?)?\d.*$/, ""), ctx.jars).known);
  const spend =
    /^(?:please )?(?:add|log|save|record|enter|note|(?:i |we )?(?:have )?(?:just )?(?:paid|spent|bought|gave))\b/;
  if ((short || spend.test(text)) && !asksSomething) {
    const when = readPeriods(text.replace(spend, " "), ctx.today);
    const money = readAmount(when.rest);
    if (money.amount > 0) {
      const paid = readPayment(money.rest);
      const isPrivate = /\bprivate(ly)?\b/.test(paid.rest);
      const subject = paid.rest
        .replace(/\b(private(ly)?|rupees?|rs|spends?|expenses?)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(?:(?:for|on|to|of|as|a|an|the|my|our|towards)\s+)+/, "")
        .replace(/(?:\s+(?:for|on|to|of|as|by|the))+$/, "");
      return {
        ...EMPTY_QUERY,
        intent: "add_spend",
        amount: money.amount,
        subject,
        payment: paid.payment,
        period: when.periods[0] ?? null,
        isPrivate,
      };
    }
    // "Add milk and bread" without a price is something to bring home
    const wanted = text.match(/^(?:please )?add (.+)/);
    if (wanted) {
      const items = readItems(wanted[1]);
      if (items.length) return { ...EMPTY_QUERY, intent: "bring_home", items };
    }
  }
  return null;
}

export function parseQuestion(raw: string, ctx: ParseContext): ParseResult {
  const text = normalize(raw);
  // Other languages are left to AI
  const isEnglish = !/[^\x00-\x7F₹–—…]/.test(text);
  const result = parseEnglish(text, ctx);
  return isEnglish ? result : { ...result, sure: false };
}

function parseEnglish(text: string, ctx: ParseContext): ParseResult {
  const action = parseAction(text, ctx);
  if (action) return { query: action, sure: true };

  const query: AskQuery = { ...EMPTY_QUERY, items: [] };
  const found = readPeriods(text, ctx.today);
  const withoutPeriods = found.rest;
  let periods = found.periods;
  if (periods.length === 2 && /\b(to|till|until|between)\b/.test(text)) {
    const [from, to] = [...periods].sort((a, b) => a.from.localeCompare(b.from));
    periods = [{ from: from.from, to: to.to }];
  }
  const intent = INTENTS.find(([words]) => words.test(text))?.[1];

  let rest = withoutPeriods;
  const byCash = intent === "breakdown" ? null : readPayment(rest);
  if (byCash && intent !== "balance") {
    query.payment = byCash.payment;
    rest = byCash.rest;
  }

  // Names of family members, then "I" and "my"
  for (const member of ctx.members) {
    const first = member.full_name.trim().split(/\s+/)[0]?.toLowerCase();
    if (!first || first.length < 2) continue;
    const name = new RegExp(`(^|[^a-z])${first.replace(/[^a-z]/g, ".")}(?=[^a-z]|$)`);
    if (name.test(rest)) {
      query.memberId = member.id;
      rest = rest.replace(name, " ");
      break;
    }
  }
  if (
    !query.memberId &&
    /\b(did|do|have|am|that|what) i\b|\bi (spen|paid|pay|bought|buy)|\bmy (own )?(spen|expens|private)|\bmyself\b/.test(
      rest
    )
  ) {
    query.memberId = ctx.me.id;
  }

  if (/how many|how often|number of/.test(text)) query.measure = "count";
  if (/\baverage\b|\bavg\b|\bper (day|week|month)\b|usually/.test(text)) {
    query.measure = "average";
  }
  if (intent === "breakdown") {
    query.groupBy = GROUPS.find(([words]) => words.test(text))?.[1] ?? "category";
  }
  if (intent === "afford" || intent === "price") {
    const money = readAmount(rest);
    query.amount = money.amount;
  }

  query.subject = rest
    .replace(/[^a-z0-9&\-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !FILLER.has(w) && !/^\d+$/.test(w))
    .join(" ")
    .trim();

  // "higher than last month" compares this month with last month
  const newestFirst = [...periods].sort((a, b) => b.from.localeCompare(a.from));
  if (intent === "compare" && newestFirst.length >= 2) {
    query.period = newestFirst[0];
    query.compareWith = newestFirst[1];
  } else if (intent === "compare" && /than|\bvs\b|versus|with/.test(text) && periods[0]) {
    query.compareWith = periods[0];
  } else {
    query.period = periods[0] ?? null;
  }

  const followsUp =
    ctx.previous !== null &&
    (/^(and|what about|how about|only|just|same|but|then|ok)\b/.test(text) ||
      (!intent && (periods.length > 0 || query.memberId !== "" || query.subject !== "")));
  if (followsUp && ctx.previous && (!intent || intent === "spend")) {
    const before = ctx.previous;
    const isData = !["add_spend", "bring_home", "set_budget", "open_page", "help"].includes(
      before.intent
    );
    if (isData) {
      const merged: AskQuery = {
        ...before,
        subject: query.subject || before.subject,
        memberId: query.memberId || before.memberId,
        payment: query.payment || before.payment,
        period: query.period ?? before.period,
        compareWith: query.period ? null : before.compareWith,
      };
      return { query: merged, sure: isClear(merged.subject, ctx) };
    }
  }

  if (!intent) {
    // Just a word, e.g. "milk" or "last month"
    query.intent = query.subject || query.period ? "spend" : "advice";
    return {
      query,
      sure: query.intent === "spend" && isClear(query.subject, ctx),
    };
  }

  query.intent = intent;
  // These are about the whole home, so other words do not change the answer
  const ignoresSubject: AskIntent[] = [
    "help",
    "overview",
    "balance",
    "tips",
    "to_buy",
    "last_run",
  ];
  if (ignoresSubject.includes(intent)) return { query, sure: true };
  if (intent === "afford") return { query, sure: query.amount > 0 };
  if (intent === "bills" || intent === "helpers" || intent === "savings") {
    query.subject = query.subject.replace(
      /\b(bills?|due|upcoming|coming|repeat|recurring|pending|subscriptions?|helpers?|unpaid|not|sav(e|ed|ing|ings)|goals?|emergency|rainy)\b/g,
      " "
    ).replace(/\s+/g, " ").trim();
  }
  if (intent === "price") {
    query.subject = query.subject
      .replace(/\b(prices?|rates?|cheap(er|est)?|best|good|current|latest|shop|store)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (intent === "stock") {
    query.subject = query.subject
      .replace(/\b(run(ning)?|out|soon|refill|finish(ing)?|stock)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (intent === "last_time" || intent === "biggest" || intent === "compare") {
    query.subject = query.subject
      .replace(/\b(expensive|costliest|long|since)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (intent === "forecast") {
    query.subject = query.subject
      .replace(/\b(cross|exceed|go|predict|expect)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return { query, sure: isClear(query.subject, ctx) };
}

function isClear(subject: string, ctx: ParseContext): boolean {
  return (
    subject === "" ||
    resolveSubject(subject, ctx.jars).known ||
    ctx.names.some((name) => {
      const known = singular(name);
      return known.includes(singular(subject)) || singular(subject).includes(known);
    }) ||
    findJar(subject, ctx.jars) !== null
  );
}
