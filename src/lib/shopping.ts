import {
  isKnownItem,
  getMarketQuantities,
  MARKET_SUB_CATEGORIES,
  parseTypedItem,
  sameItem,
  summarizeItems,
  toLocalDay,
  toMarketCategory,
  toNewItem,
  type HistoryItem,
  type NewItem,
} from "@/lib/market-list";
import type { Expense, PriceBookEntry, ShoppingItem } from "@/types/database";

/** Reading, grouping and sums for the Shopping List. Saving is in shopping-actions. */

const UNITS =
  "kg|gms?|g|grams?|l|ltrs?|litres?|liters?|ml|packs?|packets?|pcs?|pieces?|dozen|strips?|bottles?|bunch(?:es)?|cylinders?";
const QUANTITY_FIRST = new RegExp(
  `^(\\d+(?:\\.\\d+)?\\s*(?:${UNITS}))\\s+(?:of\\s+)?(.*\\S)$`,
  "i"
);
const ONLY_NUMBER = /^(\d{1,3})\s+(.*\S)$|^(.*\S)\s+(\d{1,3})$/;

const UNIT_NAMES: Array<[RegExp, string]> = [
  [/^(gms?|grams?)$/, "g"],
  [/^(l|ltrs?|litres?|liters?)$/, "L"],
  [/^pieces?$/, "pcs"],
  [/^packets?$/, "Packs"],
];

/** "2 litre" becomes "2 L" and "500 gm" becomes "500g", as in the ready lists. */
export function tidyQuantity(text: string): string {
  const match = text.trim().match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/i);
  if (!match) return text.trim();
  const typed = match[2].toLowerCase();
  let unit = UNIT_NAMES.find(([words]) => words.test(typed))?.[1] ?? typed;
  if (typed === "dozen") return `${Number(match[1]) * 12} pcs`;
  if (/^(pc|pcs)$/i.test(unit)) unit = Number(match[1]) === 1 ? "pc" : "pcs";
  if (/^packs?$/i.test(unit)) unit = Number(match[1]) === 1 ? "Pack" : "Packs";
  if (/^(strip|bottle|bunch|cylinder)/.test(unit)) {
    unit = unit.charAt(0).toUpperCase() + unit.slice(1);
  }
  return unit === "g" ? `${match[1]}g` : `${match[1]} ${unit}`;
}

/** "2 onions" means 2 kg and "6 eggs" means 6 pieces: the usual unit decides. */
function quantityFromNumber(count: string, name: string): string {
  const usual = getMarketQuantities(name, toMarketCategory("", name))[0];
  const unit = usual.match(/^1\s+(.+)$/)?.[1];
  return tidyQuantity(`${count} ${unit ?? "pcs"}`);
}

export interface TypedItem extends NewItem {
  /** False when the usual quantity was filled in */
  hasQuantity: boolean;
}

/** "2 kg oni" is "oni" with the quantity "2 kg". */
export function splitQuantity(text: string): {
  name: string;
  quantity?: string;
} {
  const first = text.trim().match(QUANTITY_FIRST);
  if (first) return { name: first[2], quantity: tidyQuantity(first[1]) };
  const { name, quantity } = parseTypedItem(text);
  if (quantity) return { name, quantity: tidyQuantity(quantity) };
  const number = text.trim().match(ONLY_NUMBER);
  if (number) {
    const count = number[1] ?? number[4];
    const rest = number[2] ?? number[3];
    // "7 Up" is a name, so this only counts for things we know
    if (Number(count) > 0 && isKnownItem(rest)) {
      return { name: rest, quantity: quantityFromNumber(count, rest) };
    }
  }
  return { name };
}

/** Understands "milk, 2 kg onion and 6 eggs". Repeats are kept once. */
export function readItems(text: string, history: HistoryItem[]): TypedItem[] {
  const items: TypedItem[] = [];
  for (const part of text.split(/[,;\n]+|\b(?:and|aur|plus)\b/i)) {
    const clean = part.trim().slice(0, 80);
    if (!clean) continue;
    const { name, quantity } = splitQuantity(clean);
    const item = {
      ...toNewItem(name, history, quantity),
      hasQuantity: Boolean(quantity),
    };
    if (!items.some((i) => sameItem(i.item_name, item.item_name))) {
      items.push(item);
    }
  }
  return items;
}

export type ItemState = "to-buy" | "basket" | "done";

export const stateOf = (item: ShoppingItem): ItemState =>
  item.settled_at ? "done" : item.is_checked ? "basket" : "to-buy";

export const groupOf = (item: ShoppingItem) =>
  MARKET_SUB_CATEGORIES.some((s) => s.name === item.category)
    ? (item.category as string)
    : toMarketCategory(item.category ?? "", item.item_name);

export interface ItemGroup {
  name: string;
  items: ShoppingItem[];
}

/** Urgent things first, then one group for each part of the shop. */
export function groupItems(items: ShoppingItem[]): ItemGroup[] {
  const groups: ItemGroup[] = [
    { name: "Urgent", items: items.filter((i) => i.is_urgent) },
    ...MARKET_SUB_CATEGORIES.map((sub) => ({
      name: sub.name,
      items: items.filter((i) => !i.is_urgent && groupOf(i) === sub.name),
    })),
  ];
  return groups.filter((g) => g.items.length > 0);
}

function measure(label: string): { unit: string; size: number } | null {
  const match = tidyQuantity(label).match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/i);
  if (!match) return null;
  const size = Number(match[1]);
  const unit = match[2].toLowerCase().replace(/(es|s)$/, "");
  if (size <= 0) return null;
  if (unit === "kg") return { unit: "g", size: size * 1000 };
  if (unit === "l") return { unit: "ml", size: size * 1000 };
  return { unit, size };
}

/**
 * A rough price: the one typed by the family, or the latest one Spendli
 * remembers, worked out for this quantity. null when nothing is known.
 */
export function roughPrice(
  item: Pick<ShoppingItem, "item_name" | "quantity_label" | "estimated_cost">,
  prices: PriceBookEntry[]
): number | null {
  if (Number(item.estimated_cost) > 0) return Number(item.estimated_cost);
  const wanted = item.quantity_label ? measure(item.quantity_label) : null;
  if (!wanted) return null;
  const known = prices
    .filter((p) => sameItem(p.item_name, item.item_name))
    .sort((a, b) => b.recorded_date.localeCompare(a.recorded_date));
  for (const entry of known) {
    const size = measure(entry.unit_label);
    if (size?.unit === wanted.unit) {
      return Math.round((Number(entry.unit_price) / size.size) * wanted.size);
    }
  }
  return null;
}

export function roughTotal(items: ShoppingItem[], prices: PriceBookEntry[]) {
  const found = items.map((i) => roughPrice(i, prices));
  return {
    total: found.reduce<number>((sum, p) => sum + (p ?? 0), 0),
    unknown: found.filter((p) => p === null).length,
  };
}

const SHOPPING_NOTE = "Shopping: ";

/** One item keeps its own name, so "how much for milk" still finds it. */
export const tripNote = (items: ShoppingItem[]) =>
  items.length === 1
    ? items[0].item_name
    : `${SHOPPING_NOTE}${summarizeItems(items, 5)}`;

export interface Trip {
  key: string;
  /** Empty for things bought before trips were saved */
  tripId: string | null;
  day: string;
  by: string | null;
  items: ShoppingItem[];
  /** null when there is no spend, or it was deleted */
  amount: number | null;
  method: Expense["payment_method"] | null;
}

const SHOW_DAYS = 30;

/** Finished shopping of the last month, newest first. */
export function getTrips(
  items: ShoppingItem[],
  expenses: Expense[],
  now = new Date()
): Trip[] {
  const from = new Date(now);
  from.setDate(from.getDate() - SHOW_DAYS);
  const byKey = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    if (!item.settled_at || new Date(item.settled_at) < from) continue;
    const key = item.trip_id ?? toLocalDay(item.settled_at);
    byKey.set(key, [...(byKey.get(key) ?? []), item]);
  }
  return [...byKey.entries()]
    .map(([key, list]): Trip => {
      const ids = new Set(list.map((i) => i.expense_id).filter(Boolean));
      const spends = expenses.filter((e) => ids.has(e.id));
      return {
        key,
        tripId: list[0].trip_id ?? null,
        day: toLocalDay(list[0].settled_at as string),
        by: list[0].checked_by ?? null,
        items: list,
        amount: spends.length
          ? spends.reduce((sum, e) => sum + Number(e.amount || 0), 0)
          : null,
        method: spends[0]?.payment_method ?? null,
      };
    })
    .sort((a, b) =>
      (b.items[0].settled_at ?? "").localeCompare(a.items[0].settled_at ?? "")
    );
}
