import type { AppTabId } from "@/components/tabs/home-tab";
import {
  getBudgets,
  getDueBills,
  guessMonthEnd,
  joinNames,
  money,
  whenDue,
} from "@/lib/ask-spendli/facts";
import { addDays, daysBetween, thisMonth } from "@/lib/ask-spendli/periods";
import type { AskData } from "@/lib/ask-spendli/types";

/** Questions shown on each page. Every one has an exact answer without AI. */
export const PAGE_QUESTIONS: Record<AppTabId, string[]> = {
  home: [
    "How are we doing this month?",
    "Why was this month higher than last month?",
    "What will we spend by month end?",
    "How can we save money?",
  ],
  about: [
    "How are we doing this month?",
    "Why was this month higher than last month?",
    "What will we spend by month end?",
    "How can we save money?",
  ],
  add: [
    "Show our latest spends",
    "How much did we spend on groceries this month?",
    "What were our biggest spends?",
    "Which day do we spend the most?",
  ],
  forecast: [
    "Which bills are coming up?",
    "What will we spend by month end?",
    "When did we last pay electricity?",
    "Can we afford ₹5,000?",
  ],
  jars: [
    "Which budget is almost used up?",
    "Will we stay within budget?",
    "How are our savings goals?",
    "Which category costs us the most?",
  ],
  vendors: [
    "Which helpers are not paid yet?",
    "How much did we pay for home help this year?",
    "Which bills are coming up?",
    "How much money do we have?",
  ],
  udhaar: [
    "Open udhaar",
    "How much cash and bank money do we have?",
    "What bills are coming up?",
  ],
  shopping: [
    "What do we need to buy?",
    "What is running out soon?",
    "Which grocery items cost us the most?",
    "Which item prices do you remember?",
  ],
  market: [
    "What is running out soon?",
    "What was our last market run?",
    "When did we last buy milk?",
    "Which item prices do you remember?",
  ],
  reports: [
    "Show our monthly spending",
    "Which category grew the most?",
    "How much did we save in the last 3 months?",
    "How much did we spend on medical this year?",
  ],
  family: [
    "Who spent the most this month?",
    "How are we doing this month?",
    "Did we pay more by cash or UPI?",
    "Which category costs us the most?",
  ],
  profile: [
    "How much did I spend this month?",
    "What were my biggest spends?",
    "How much is left in the family budget?",
    "What can you do?",
  ],
};

export interface GoodToKnow {
  text: string;
  question: string;
  isWarning: boolean;
}

/** Up to three short notes, most urgent first. Tapping one asks about it. */
export function getGoodToKnow(data: AskData): GoodToKnow[] {
  const { today } = data;
  const notes: GoodToKnow[] = [];

  const due = getDueBills(data);
  const late = due.filter((b) => b.date < today);
  const soon = due.filter((b) => b.date >= today && b.date <= addDays(today, 3));
  if (late.length) {
    notes.push({
      text: `${joinNames(late.slice(0, 2).map((b) => b.title))}${
        late.length > 2 ? ` and ${late.length - 2} more` : ""
      } ${late.length === 1 ? "is" : "are"} late`,
      question: "Which bills are coming up?",
      isWarning: true,
    });
  } else if (soon.length) {
    notes.push({
      text: `${soon[0].title}, ${money(soon[0].amount)}, is due ${whenDue(soon[0].date, today)}`,
      question: "Which bills are coming up?",
      isWarning: false,
    });
  }

  const full = getBudgets(data, thisMonth(today)).find(
    (b) => b.limit > 0 && b.percent > 85
  );
  if (full) {
    notes.push({
      text:
        full.left < 0
          ? `${full.name} is over by ${money(-full.left)}`
          : `Only ${money(full.left)} left in ${full.name}`,
      question: "Which budget is almost used up?",
      isWarning: true,
    });
  }

  const limit = Number(data.household.monthly_budget_limit || 0);
  const guess = guessMonthEnd(data);
  if (limit > 0 && !guess.isEarly && guess.spent > 0) {
    const over = guess.total - limit;
    notes.push({
      text:
        over > 0
          ? `You may go about ${money(over)} over budget by month end`
          : `On track to stay about ${money(-over)} under budget`,
      question: "What will we spend by month end?",
      isWarning: over > 0,
    });
  }

  const out = data.pantry
    .filter((p) => daysBetween(today, p.next_expected_date) <= 3)
    .map((p) => p.item_name);
  if (out.length) {
    notes.push({
      text: `${joinNames(out.slice(0, 2))} may run out soon`,
      question: "What is running out soon?",
      isWarning: false,
    });
  }
  return notes.slice(0, 3);
}
