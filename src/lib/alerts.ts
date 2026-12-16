import { formatCurrency } from "@/lib/utils";

/**
 * Words and buttons of phone alerts. Used by the app and by the server. The
 * buttons are handled in public/sw.js, which sends them to /api/alert-action.
 */

/** People can switch each kind off in My Profile */
export const ALERT_KINDS = [
  { kind: "spends", label: "Spends and budgets" },
  { kind: "bills", label: "Bills and helpers to pay" },
  { kind: "shopping", label: "Shopping List" },
  { kind: "market", label: "Bring Home" },
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number]["kind"];

/** What an alert is about. It decides the buttons and the page a tap opens. */
export type AlertAbout =
  | { type: "bill"; id: string; dueDate: string; amount: number }
  | { type: "spend" | "question" | "reply"; id: string }
  // A message from Spendli to everyone
  | { type: "news" };

export interface AlertButton {
  action: string;
  title: string;
  type?: "text";
  placeholder?: string;
}

export interface AlertExtras {
  url: string;
  tag?: string;
  actions: AlertButton[];
  about?: AlertAbout;
}

export function alertExtras(about?: AlertAbout): AlertExtras {
  if (!about) return { url: "/", actions: [] };
  if (about.type === "news") return { about, url: "/", actions: [] };
  if (about.type === "bill") {
    return {
      about,
      url: `/?open=bill&id=${about.id}`,
      tag: `spendli-bill-${about.id}-${about.dueDate}`,
      actions: [
        about.amount > 0
          ? {
              action: "bill-paid",
              title: `Paid ${formatCurrency(about.amount)}`,
            }
          : // Nobody knows the amount yet, so it has to be typed in the app
            { action: "open", title: "Mark as paid" },
        { action: "bill-later", title: "Remind me tomorrow" },
      ],
    };
  }
  const url = `/?open=spend&id=${about.id}`;
  if (about.type === "spend") {
    return {
      about,
      url,
      tag: `spendli-spend-${about.id}`,
      actions: [
        { action: "heart", title: "Send a heart" },
        { action: "ask", title: "What was this for?" },
      ],
    };
  }
  if (about.type === "question") {
    return {
      about,
      url,
      tag: `spendli-question-${about.id}`,
      actions: [
        {
          action: "answer",
          title: "Answer",
          type: "text",
          placeholder: "What was it for?",
        },
      ],
    };
  }
  return { about, url, actions: [] };
}

export function expensePhoneAlert(
  actorName: string,
  amount: number,
  category: string,
  note?: string | null,
  /** Adds the buttons to reply from the alert */
  spendId?: string
) {
  return {
    kind: "spends" as const,
    title: `${actorName} logged ${formatCurrency(amount)}`,
    body: `${category}${note ? ` - ${note}` : ""}`,
    ...(spendId && { about: { type: "spend" as const, id: spendId } }),
  };
}

export type ReplyKind = "heart" | "thanks" | "ask" | "answer";

export function replyAlert(
  name: string,
  kind: ReplyKind,
  spend: { id: string; amount: number; category: string; note: string | null },
  text?: string | null
) {
  const what = `${spend.note || spend.category}, ${formatCurrency(
    Number(spend.amount)
  )}`;
  const about: AlertAbout = {
    type: kind === "ask" ? "question" : "reply",
    id: spend.id,
  };
  const words = {
    heart: [`${name} sent you a heart`, `For ${what}`],
    thanks: [`${name} says thank you`, `For ${what}`],
    ask: [`${name} asks: What was this for?`, what],
    answer: [`${name} answered you`, `${what}: ${text ?? ""}`],
  }[kind];
  return { kind: "spends" as const, title: words[0], body: words[1], about };
}
