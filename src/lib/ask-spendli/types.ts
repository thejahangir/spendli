import type {
  AISuggestion,
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  MarketRequest,
  PantryCycle,
  PaymentMethod,
  PriceBookEntry,
  Profile,
  RecurringSubscription,
  ShoppingItem,
  Vendor,
} from "@/types/database";

/** Everything Ask Spendli can answer or do. */
export const ASK_INTENTS = [
  "spend", // how much / how many times / average
  "list", // show the spends
  "biggest",
  "breakdown",
  "compare",
  "last_time",
  "budget",
  "forecast",
  "afford",
  "savings",
  "balance",
  "bills",
  "helpers",
  "price",
  "stock",
  "to_buy",
  "last_run",
  "tips",
  "overview",
  "help",
  "advice", // open question, answered by AI from a summary
  "add_spend",
  "bring_home",
  "set_budget",
  "open_page",
] as const;
export type AskIntent = (typeof ASK_INTENTS)[number];

export const GROUPINGS = [
  "category",
  "member",
  "month",
  "payment",
  "weekday",
] as const;
export type AskGrouping = (typeof GROUPINGS)[number];

export const ASK_PAGES = [
  "home",
  "add",
  "forecast",
  "jars",
  "vendors",
  "udhaar",
  "shopping",
  "market",
  "reports",
  "family",
  "profile",
] as const;
export type AskPage = (typeof ASK_PAGES)[number];

/** Both days are included, as YYYY-MM-DD. */
export interface Period {
  from: string;
  to: string;
}

export interface AskItem {
  name: string;
  quantity: string;
}

export interface AskQuery {
  intent: AskIntent;
  period: Period | null;
  compareWith: Period | null;
  /** What it is about, e.g. "milk". Empty means everything. */
  subject: string;
  /** Profile id. Empty means the whole family. */
  memberId: string;
  payment: PaymentMethod | "";
  groupBy: AskGrouping | "";
  measure: "total" | "count" | "average";
  amount: number;
  /** For "increase by 500" and "reduce by 500" */
  amountIs: "exact" | "more" | "less";
  items: AskItem[];
  page: AskPage | "";
  isPrivate: boolean;
}

export const EMPTY_QUERY: AskQuery = {
  intent: "help",
  period: null,
  compareWith: null,
  subject: "",
  memberId: "",
  payment: "",
  groupBy: "",
  measure: "total",
  amount: 0,
  amountIs: "exact",
  items: [],
  page: "",
  isPrivate: false,
};

export interface AskData {
  /** Today on the person's phone */
  today: string;
  me: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  goals: GoalJar[];
  /** Newest first. Private spends of other people are never in here. */
  expenses: Expense[];
  vendors: Vendor[];
  subscriptions: RecurringSubscription[];
  suggestions: AISuggestion[];
  pantry: PantryCycle[];
  prices: PriceBookEntry[];
  marketRequests: MarketRequest[];
  shopping: ShoppingItem[];
  /** Minutes between the phone's clock and UTC, as given by getTimezoneOffset */
  utcOffset: number;
}

export interface AskFact {
  label: string;
  value: string;
  tone?: "good" | "warn";
}

export interface AskBar {
  label: string;
  amount: number;
  hint?: string;
  tone?: "good" | "warn";
}

export interface AskSpendRow {
  id: string;
  title: string;
  date: string;
  amount: number;
  who: string;
  isPrivate: boolean;
}

export type AskAction =
  | {
      kind: "add_spend";
      amount: number;
      item: string;
      /** Used for price memory, e.g. "2 L". Can be empty */
      quantity: string;
      category: string;
      jarId: string;
      /** Empty means: use the one chosen last time */
      paymentMethod: PaymentMethod | "";
      date: string;
      isPrivate: boolean;
    }
  | {
      kind: "bring_home";
      items: Array<{
        item_name: string;
        quantity_label: string;
        category: string;
      }>;
      /** Open list to add to. Empty means a new list. */
      requestId: string;
      listName: string;
      /** Items that are in that open list already */
      onList: string[];
    }
  | {
      kind: "set_budget";
      jarId: string;
      jarName: string;
      from: number;
      to: number;
    };

export type AskBlock =
  | { type: "facts"; rows: AskFact[] }
  | { type: "bars"; title: string; rows: AskBar[] }
  | { type: "spends"; title: string; total: number; rows: AskSpendRow[] }
  | { type: "action"; action: AskAction }
  | { type: "link"; label: string; page: AskPage };

export interface AskAnswer {
  text: string;
  /** Small print, e.g. what was counted */
  note?: string;
  blocks: AskBlock[];
  followUps: string[];
  /** The answer may contain the person's own private spends */
  hasPrivate?: boolean;
}

export interface AskResponse extends AskAnswer {
  query: AskQuery;
  /** True when AI wrote the words, so the person can be told */
  byAi?: boolean;
  /** The follow-up questions in the chosen language, in the same order */
  followUpLabels?: string[];
}
