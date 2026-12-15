import type { BudgetJar, Expense } from "@/types/database";
import { MARKET_SUB_CATEGORIES } from "@/lib/market-list";
import { SPEND_CATEGORIES, toSpendCategory } from "@/lib/spend-categories";

/** Works out which spends a word like "milk" or "electricity" is about. */

export interface Subject {
  /** Nice name for the answer */
  label: string;
  /** False when the word is not in any list, so it is only a text search */
  known: boolean;
  /** True for a whole budget or category, false for one item */
  wide: boolean;
  matches: (expense: Expense) => boolean;
}

export const singular = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word) =>
      word
        .replace(/([^aeiou])ies$/, "$1y")
        .replace(/oes$/, "o")
        .replace(/([^s])s$/, "$1")
    )
    .join(" ");

const CATEGORY_WORDS: Array<[RegExp, string]> = [
  [/^(grocery|grocer|ration|kitchen|food|grocery item|household)$/, "Groceries"],
  [/^(bill|utility|home bill)$/, "Bills"],
  [/^(home help|house help|help|helper|servant|staff)$/, "Home Help"],
  [/^(medical|medicine|health|doctor|hospital|healthcare)$/, "Medical"],
  [/^(school|education|kid|children|study)$/, "School"],
  [/^(travel|transport|commute|travelling|traveling)$/, "Travel"],
  [/^(rent|house rent|home rent)$/, "Rent & Home"],
];

// Different words for the same thing
const SAME_THINGS: string[][] = [
  ["petrol", "diesel", "fuel"],
  ["electricity", "electric", "current bill", "power bill", "eb bill"],
  ["wifi", "wi-fi", "internet", "broadband"],
  ["gas", "cylinder", "lpg"],
  ["recharge", "mobile", "phone bill"],
  ["cab", "taxi", "auto", "uber", "ola"],
  ["eating out", "restaurant", "hotel", "dining", "zomato", "swiggy"],
  ["maid", "maid salary"],
  ["cook", "cook salary"],
  ["clothe", "clothes", "clothing", "dress"],
  ["gift", "present"],
  ["tuition", "tution", "coaching"],
  ["meat", "chicken", "mutton", "fish"],
];

const ITEM_NAMES = new Set(
  [
    ...MARKET_SUB_CATEGORIES.flatMap((s) => s.items),
    ...SPEND_CATEGORIES.flatMap((c) => c.subCategories.flatMap((s) => s.items)),
  ].map((i) => singular(i.name))
);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when the text has this word or phrase, also inside "Amul Milk". */
const hasPhrase = (text: string, phrase: string) =>
  new RegExp(`(^|[^a-z])${escape(phrase)}([^a-z]|$)`).test(text);

function textOf(expense: Expense, jarNames: Map<string, string>): string {
  const jar = expense.jar_id ? (jarNames.get(expense.jar_id) ?? "") : "";
  return singular(`${expense.note ?? ""} ${expense.category} ${jar}`);
}

const titleCase = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export function resolveSubject(raw: string, jars: BudgetJar[]): Subject {
  const word = singular(raw);
  const jarNames = new Map(jars.map((j) => [j.id, j.name]));

  const category =
    CATEGORY_WORDS.find(([pattern]) => pattern.test(word))?.[1] ??
    SPEND_CATEGORIES.find((c) => singular(c.label) === word)?.label;
  const jar = jars.find((j) => singular(j.name) === word);
  if (jar || category) {
    return {
      label: jar?.name ?? category ?? raw,
      known: true,
      wide: true,
      matches: (e) =>
        (jar !== undefined && e.jar_id === jar.id) ||
        (category !== undefined &&
          toSpendCategory(e.category, e.note ?? "") === category),
    };
  }

  // "Vegetables" also means onions, tomatoes and so on
  const group = MARKET_SUB_CATEGORIES.find(
    (s) => singular(s.name) === word || singular(s.name.split(/[,&]/)[0]) === word
  );
  const sameThing = SAME_THINGS.find((words) =>
    words.some((w) => singular(w) === word)
  );
  const phrases = [
    word,
    ...(group ? group.items.map((i) => singular(i.name)) : []),
    ...(sameThing ?? []).map(singular),
  ];
  const parts = word.split(" ").filter((p) => p.length > 1);

  return {
    label: titleCase(raw.trim()),
    wide: false,
    known: Boolean(group || sameThing || ITEM_NAMES.has(word)),
    matches: (e) => {
      const text = textOf(e, jarNames);
      return (
        phrases.some((p) => hasPhrase(text, p)) ||
        (parts.length > 1 && parts.every((p) => hasPhrase(text, p)))
      );
    },
  };
}

/** Best budget for a name the person used, or null. */
export function findJar(raw: string, jars: BudgetJar[]): BudgetJar | null {
  const word = singular(raw);
  if (!word) return null;
  const exact = jars.find((j) => singular(j.name) === word);
  if (exact) return exact;
  const part = jars.find((j) => {
    const name = singular(j.name);
    return hasPhrase(name, word) || hasPhrase(word, name);
  });
  if (part) return part;
  const category = CATEGORY_WORDS.find(([p]) => p.test(word))?.[1];
  const hints = SPEND_CATEGORIES.find((c) => c.label === category)?.budgetHints;
  return (
    jars.find((j) => hints?.some((h) => j.name.toLowerCase().includes(h))) ??
    null
  );
}
