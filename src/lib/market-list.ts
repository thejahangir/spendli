import type { MarketRequest, MarketRequestItem } from "@/types/database";
import { createRecordId } from "@/lib/add-spend-helpers";
import { toSpendCategory } from "@/lib/spend-categories";

/** Items and helpers for Bring Home lists. The first quantity is the usual one. */

export interface MarketItem {
  name: string;
  quantities: string[];
}

export interface MarketSubCategory {
  name: string;
  items: MarketItem[];
}

export interface MarketCategory {
  name: string;
  icon: string;
  subCategories: MarketSubCategory[];
}

const item = (name: string, ...quantities: string[]): MarketItem => ({
  name,
  quantities,
});

export const MARKET_CATEGORIES: MarketCategory[] = [
  {
    name: "Groceries",
    icon: "shopping-basket",
    subCategories: [
      {
        name: "Vegetables",
        items: [
          item("Onions", "1 kg", "500g", "2 kg", "5 kg"),
          item("Tomatoes", "1 kg", "500g", "2 kg"),
          item("Potatoes", "1 kg", "500g", "2 kg", "5 kg"),
          item("Green Chillies", "100g", "250g"),
          item("Coriander", "1 Bunch", "2 Bunches"),
          item("Ginger", "100g", "250g"),
          item("Garlic", "250g", "100g", "500g"),
          item("Carrots", "500g", "250g", "1 kg"),
          item("Spinach", "1 Bunch", "2 Bunches"),
        ],
      },
      {
        name: "Fruits",
        items: [
          item("Bananas", "12 pcs", "6 pcs"),
          item("Apples", "1 kg", "500g", "2 kg"),
          item("Oranges", "1 kg", "500g", "2 kg"),
          item("Grapes", "500g", "1 kg"),
          item("Mangoes", "1 kg", "2 kg", "5 kg"),
          item("Lemons", "6 pcs", "4 pcs", "12 pcs"),
        ],
      },
      {
        name: "Milk & Dairy",
        items: [
          item("Milk", "1 L", "500 ml", "2 L"),
          item("Curd", "500g", "200g", "1 kg"),
          item("Paneer", "200g", "500g", "1 kg"),
          item("Butter", "100g", "500g"),
          item("Ghee", "500 ml", "1 L"),
          item("Cheese", "1 Pack", "2 Packs"),
        ],
      },
      {
        name: "Bread & Eggs",
        items: [
          item("Bread", "1 Pack", "2 Packs"),
          item("Eggs", "12 pcs", "6 pcs", "30 pcs"),
          item("Buns", "1 Pack", "2 Packs"),
        ],
      },
      {
        name: "Rice, Atta & Dal",
        items: [
          item("Rice", "5 kg", "1 kg", "10 kg", "25 kg"),
          item("Atta", "5 kg", "1 kg", "10 kg"),
          item("Dal", "1 kg", "500g", "2 kg"),
          item("Besan", "500g", "1 kg"),
          item("Rava", "500g", "1 kg"),
          item("Poha", "500g", "1 kg"),
        ],
      },
      {
        name: "Oil, Sugar & Masala",
        items: [
          item("Cooking Oil", "1 L", "2 L", "5 L"),
          item("Sugar", "1 kg", "2 kg", "5 kg"),
          item("Salt", "1 kg", "2 kg"),
          item("Turmeric", "100g", "200g", "500g"),
          item("Chilli Powder", "100g", "200g", "500g"),
          item("Garam Masala", "100g", "50g", "200g"),
        ],
      },
      {
        name: "Meat & Fish",
        items: [
          item("Chicken", "1 kg", "500g", "2 kg"),
          item("Mutton", "500g", "1 kg"),
          item("Fish", "1 kg", "500g", "2 kg"),
        ],
      },
      {
        name: "Tea, Snacks & Drinks",
        items: [
          item("Tea", "250g", "500g", "1 kg"),
          item("Coffee", "100g", "50g", "200g"),
          item("Biscuits", "1 Pack", "2 Packs", "5 Packs"),
          item("Namkeen", "1 Pack", "2 Packs"),
          item("Noodles", "1 Pack", "2 Packs", "4 Packs"),
          item("Juice", "1 L", "200 ml", "2 L"),
        ],
      },
    ],
  },
  {
    name: "Household",
    icon: "home",
    subCategories: [
      {
        name: "Home Cleaning",
        items: [
          item("Detergent", "1 kg", "500g", "2 kg", "1 L"),
          item("Dishwash", "500g", "250g", "1 L"),
          item("Floor Cleaner", "1 L", "500 ml", "2 L"),
          item("Toilet Cleaner", "500 ml", "1 L"),
          item("Scrubber", "1 pc", "3 pcs"),
          item("Broom", "1 pc", "2 pcs"),
        ],
      },
      {
        name: "Kitchen & Home Items",
        items: [
          item("Trash Bags", "1 Pack", "2 Packs"),
          item("Tissue Paper", "1 Pack", "2 Packs"),
          item("Mosquito Refill", "1 pc", "2 pcs"),
          item("Batteries", "2 pcs", "4 pcs"),
          item("Light Bulb", "1 pc", "2 pcs"),
          item("Gas Cylinder", "1 Cylinder", "2 Cylinders"),
        ],
      },
      {
        name: "Pooja Items",
        items: [
          item("Agarbatti", "1 Pack", "2 Packs"),
          item("Camphor", "1 Pack", "2 Packs"),
          item("Flowers", "1 Pack", "2 Packs"),
        ],
      },
    ],
  },
  {
    name: "Health & Care",
    icon: "heart-pulse",
    subCategories: [
      {
        name: "Medicines",
        items: [
          item("Fever Tablets", "1 Strip", "2 Strips"),
          item("Cold Tablets", "1 Strip", "2 Strips"),
          item("Cough Syrup", "1 Bottle", "2 Bottles"),
          item("ORS", "2 Packs", "5 Packs"),
        ],
      },
      {
        name: "First Aid",
        items: [
          item("Bandages", "1 Pack", "2 Packs"),
          item("Cotton", "1 Pack", "2 Packs"),
          item("Pain Balm", "1 pc", "2 pcs"),
          item("Antiseptic", "1 Bottle", "2 Bottles"),
        ],
      },
      {
        name: "Bath & Hair",
        items: [
          item("Soap", "1 pc", "2 pcs", "4 pcs"),
          item("Shampoo", "1 Bottle", "2 Bottles"),
          item("Hair Oil", "1 Bottle", "2 Bottles"),
          item("Hand Wash", "1 Bottle", "2 Bottles"),
        ],
      },
      {
        name: "Teeth & Face",
        items: [
          item("Toothpaste", "1 pc", "2 pcs"),
          item("Toothbrush", "1 pc", "2 pcs", "4 pcs"),
          item("Face Wash", "1 pc", "2 pcs"),
          item("Face Cream", "1 pc", "2 pcs"),
        ],
      },
      {
        name: "Pads & Shaving",
        items: [
          item("Sanitary Pads", "1 Pack", "2 Packs"),
          item("Razor", "1 pc", "2 pcs", "5 pcs"),
          item("Shaving Cream", "1 pc", "2 pcs"),
        ],
      },
      {
        name: "Baby Care",
        items: [
          item("Diapers", "1 Pack", "2 Packs"),
          item("Baby Wipes", "1 Pack", "2 Packs"),
          item("Baby Food", "1 Pack", "2 Packs"),
        ],
      },
    ],
  },
  {
    name: "School",
    icon: "graduation-cap",
    subCategories: [
      {
        name: "School Items",
        items: [
          item("Notebook", "1 pc", "2 pcs", "5 pcs"),
          item("Pen", "1 pc", "2 pcs", "5 pcs"),
          item("Pencil", "1 pc", "2 pcs", "5 pcs"),
          item("Eraser", "1 pc", "2 pcs"),
          item("Glue", "1 pc", "2 pcs"),
          item("Chart Paper", "1 pc", "2 pcs", "5 pcs"),
        ],
      },
    ],
  },
  {
    name: "Others",
    icon: "gift",
    subCategories: [
      {
        name: "Other Items",
        items: [
          item("Pet Food", "1 Pack", "2 Packs"),
          item("Gift Wrap", "1 pc", "2 pcs"),
          item("Newspaper", "1 pc", "2 pcs"),
        ],
      },
    ],
  },
];

/** Every sub category in one list. A list item is saved with this name. */
export const MARKET_SUB_CATEGORIES = MARKET_CATEGORIES.flatMap(
  (c) => c.subCategories
);

const WEIGHTS = ["1 Pack", "250g", "500g", "1 kg"];
const DEFAULT_QUANTITIES: Record<string, string[]> = {
  Vegetables: ["1 kg", "250g", "500g", "2 kg"],
  Fruits: ["1 kg", "500g", "2 kg", "6 pcs"],
  "Milk & Dairy": ["1 Pack", "500g", "1 kg", "500 ml", "1 L"],
  "Bread & Eggs": ["1 Pack", "2 Packs", "6 pcs"],
  "Rice, Atta & Dal": ["1 kg", "500g", "2 kg", "5 kg"],
  "Oil, Sugar & Masala": [...WEIGHTS, "1 L"],
  "Meat & Fish": ["1 kg", "500g", "2 kg"],
  "Tea, Snacks & Drinks": [...WEIGHTS, "1 L"],
};
const ANY_QUANTITY = ["1 pc", "2 pcs", "1 Pack", "2 Packs"];

const clean = (text: string) =>
  text.trim().toLowerCase().replace(/\s+/g, " ");

/** "Onion" and "Onions" are the same thing. */
export const sameItem = (a: string, b: string) =>
  toSingular(a) === toSingular(b);

/** Makes "onions" and "onion" the same word. */
const toSingular = (text: string) =>
  clean(text)
    .split(" ")
    .map((word) =>
      word
        .replace(/ies$/, "y")
        .replace(/oes$/, "o")
        .replace(/([^s])s$/, "$1")
    )
    .join(" ");

const KNOWN_ITEMS = MARKET_SUB_CATEGORIES.flatMap((sub) =>
  sub.items.map((known) => ({ sub, known, words: toSingular(known.name) }))
);

/**
 * Finds the item. "Amul Milk" counts as "Milk" and "onion" as "Onions".
 * The last word says what a thing is, so "milk bread" is bread.
 */
function findKnownItem(name: string) {
  const typed = ` ${toSingular(name)} `;
  let best: (typeof KNOWN_ITEMS)[number] | null = null;
  let bestEnd = -1;
  for (const entry of KNOWN_ITEMS) {
    const at = typed.lastIndexOf(` ${entry.words} `);
    if (at === -1) continue;
    const end = at + entry.words.length;
    const longer = best !== null && entry.words.length > best.words.length;
    if (end > bestEnd || (end === bestEnd && longer)) {
      best = entry;
      bestEnd = end;
    }
  }
  return best;
}

export const isKnownItem = (name: string) => findKnownItem(name) !== null;

// Checked from top to bottom, so the order matters
const SUB_CATEGORY_WORDS: Array<[RegExp, string]> = [
  [/bandage|plaster|ointment|\bbalm\b|dettol|antiseptic/, "First Aid"],
  [/medic|tablet|capsule|syrup|\bpills?\b|crocin|pharma|drops/, "Medicines"],
  [/\bbaby\b|diaper/, "Baby Care"],
  [/\bpads?\b|razor|shav/, "Pads & Shaving"],
  [/tooth|\bface\b|\bcream\b|lotion|lip balm/, "Teeth & Face"],
  [/\bsoap|shampoo|\bhair\b|hand ?wash|deodorant/, "Bath & Hair"],
  [
    /detergent|washing|dishwash|cleaner|\bmop\b|broom|phenyl|scrub|bleach/,
    "Home Cleaning",
  ],
  [/pooja|puja|agarbatti|incense|camphor|diya/, "Pooja Items"],
  [
    /trash|garbage|tissue|\bfoil\b|bulb|batter(y|ies)|mosquito|matchbox|candle|cylinder/,
    "Kitchen & Home Items",
  ],
  [/notebook|pencil|\bpens?\b|eraser|crayon|stationery|school/, "School Items"],
  [/bread|\beggs?\b|\bbuns?\b|\bpav\b|\brusk/, "Bread & Eggs"],
  [/chicken|mutton|\bmeat|\bfish\b|prawn/, "Meat & Fish"],
  [
    /\btea\b|coffee|biscuit|noodle|pasta|snack|chips|juice|drink|chocolate|ketchup|sauce|\bjam\b/,
    "Tea, Snacks & Drinks",
  ],
  [
    /\boil\b|sugar|\bsalt\b|spice|masala|powder|jaggery|turmeric|jeera|mustard|pepper/,
    "Oil, Sugar & Masala",
  ],
  [
    /\brice\b|\batta\b|flour|maida|\brava\b|besan|\bdal\b|poha|rajma|chana|oats/,
    "Rice, Atta & Dal",
  ],
  [/milk|curd|dahi|yogurt|paneer|butter|cheese|\bghee\b|dairy/, "Milk & Dairy"],
  [
    /fruit|apple|banana|mango|grape|orange|lemon|papaya|guava|melon|pomegranate/,
    "Fruits",
  ],
  [
    /veg|onion|tomato|potato|coriander|chilli|ginger|garlic|spinach|palak|carrot|beans|brinjal|cabbage|cauliflower|bhindi|cucumber|\bpeas\b/,
    "Vegetables",
  ],
];

// Lists saved earlier used these names
const OLDER_NAMES: Array<[RegExp, string]> = [
  [/milk/i, "Milk & Dairy"],
  [/vegetable/i, "Vegetables"],
  [/grocer|staple/i, "Rice, Atta & Dal"],
  [/personal/i, "Bath & Hair"],
  [/medical/i, "Medicines"],
  [/home/i, "Kitchen & Home Items"],
];

/** The sub category an item belongs to. Also understands older names. */
export function toMarketCategory(category: string, itemName: string): string {
  const known = findKnownItem(itemName);
  if (known) return known.sub.name;
  const exact = MARKET_SUB_CATEGORIES.find((s) => sameItem(s.name, category));
  if (exact && exact.name !== "Other Items") return exact.name;
  const byWord = SUB_CATEGORY_WORDS.find(([words]) =>
    words.test(clean(itemName))
  );
  if (byWord) return byWord[1];
  return (
    OLDER_NAMES.find(([words]) => words.test(category))?.[1] ?? "Other Items"
  );
}

/** The Add Spend category this item is saved under once it is bought. */
export function toExpenseCategory(it: {
  item_name: string;
  category: string;
}): string {
  if (/cylinder/i.test(it.item_name)) return "Bills";
  const sub = toMarketCategory(it.category, it.item_name);
  if (sub === "Medicines" || sub === "First Aid") return "Medical";
  const main = MARKET_CATEGORIES.find((c) =>
    c.subCategories.some((s) => s.name === sub)
  )?.name;
  if (main === "School") return main;
  if (main === "Others") return toSpendCategory("", it.item_name);
  return "Groceries";
}

export function getMarketQuantities(
  itemName: string,
  category: string
): string[] {
  return (
    findKnownItem(itemName)?.known.quantities ??
    DEFAULT_QUANTITIES[category] ??
    ANY_QUANTITY
  );
}

export interface NewItem {
  item_name: string;
  quantity_label: string;
  category: string;
}

export interface DraftItem extends NewItem {
  id: string;
}

export interface ListDraft {
  /** Same id on every retry, so sending again can never create a second list */
  requestId: string;
  items: DraftItem[];
  assignedTo: string | null;
  urgent: boolean;
  note: string;
}

export function createDraft(): ListDraft {
  return {
    requestId: createRecordId(),
    items: [],
    assignedTo: null,
    urgent: false,
    note: "",
  };
}

const draftKey = (householdId: string, profileId: string) =>
  `spendli_bring_home_draft_${householdId}_${profileId}`;

export function loadDraft(householdId: string, profileId: string): ListDraft {
  try {
    const raw = window.localStorage.getItem(draftKey(householdId, profileId));
    const draft = raw ? (JSON.parse(raw) as ListDraft) : null;
    if (draft?.requestId && Array.isArray(draft.items)) return draft;
  } catch {
    // Start with an empty list
  }
  return createDraft();
}

export function storeDraft(
  householdId: string,
  profileId: string,
  draft: ListDraft
) {
  try {
    const key = draftKey(householdId, profileId);
    if (draft.items.length || draft.note || draft.urgent || draft.assignedTo) {
      window.localStorage.setItem(key, JSON.stringify(draft));
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // The list still works, it just will not be remembered
  }
}

export interface HistoryItem extends NewItem {
  count: number;
}

/** Items the family has asked for before, most frequent first. */
export function buildItemHistory(
  requests: Array<Pick<MarketRequest, "market_request_items">>
): HistoryItem[] {
  const byName = new Map<string, HistoryItem>();
  // Newest list first, so the latest quantity is the one that is kept
  for (const request of requests) {
    for (const it of request.market_request_items ?? []) {
      const key = toSingular(it.item_name);
      const seen = byName.get(key);
      if (seen) seen.count += 1;
      else {
        byName.set(key, {
          item_name: it.item_name,
          quantity_label: it.quantity_label || "1 Pack",
          category: toMarketCategory(it.category, it.item_name),
          count: 1,
        });
      }
    }
  }
  return [...byName.values()].sort((a, b) => b.count - a.count);
}

export function getUsualItems(history: HistoryItem[]): NewItem[] {
  if (history.length >= 3) return history.slice(0, 6);
  return ["Milk", "Tomatoes", "Onions", "Cooking Oil", "Bread"].map((name) =>
    toNewItem(name, history)
  );
}

/** Fills in the usual quantity and group for a name. */
export function toNewItem(
  name: string,
  history: HistoryItem[],
  quantity?: string
): NewItem {
  const before = history.find((h) => sameItem(h.item_name, name));
  const category = before?.category ?? toMarketCategory("", name);
  const typed = name.trim().replace(/\s+/g, " ");
  const listed = findKnownItem(name)?.known.name;
  const options = getMarketQuantities(name, category);
  // Older lists used "1 Pack" for everything, also for milk and eggs
  const lastFits =
    before?.quantity_label !== "1 Pack" || options.includes("1 Pack");
  return {
    item_name:
      before?.item_name ??
      (listed && sameItem(listed, name)
        ? listed
        : typed.charAt(0).toUpperCase() + typed.slice(1)),
    quantity_label:
      quantity || (lastFits && before?.quantity_label) || options[0],
    category,
  };
}

/** Understands a quantity typed with the name, e.g. "Besan 500g". */
export function parseTypedItem(text: string): {
  name: string;
  quantity?: string;
} {
  const match = text
    .trim()
    .match(
      /^(.*\S)\s+(\d+(?:\.\d+)?\s*(?:kg|gm?|grams?|l|ltr|litres?|ml|packs?|pcs?|dozen|strips?|bottles?))$/i
    );
  return match
    ? { name: match[1], quantity: match[2] }
    : { name: text.trim() };
}

export function suggestItems(text: string, history: HistoryItem[]): NewItem[] {
  const typed = clean(parseTypedItem(text).name);
  if (!typed) return [];
  const names = new Map<string, string>();
  for (const h of history) names.set(clean(h.item_name), h.item_name);
  for (const sub of MARKET_SUB_CATEGORIES) {
    for (const known of sub.items) {
      if (!names.has(clean(known.name))) {
        names.set(clean(known.name), known.name);
      }
    }
  }
  return [...names.entries()]
    .filter(([key]) => key.includes(typed))
    .sort(
      ([a], [b]) => Number(b.startsWith(typed)) - Number(a.startsWith(typed))
    )
    .slice(0, 5)
    .map(([, name]) => toNewItem(name, history));
}

/** "Milk, Bread + 3 more" */
export function summarizeItems(
  items: Array<{ item_name: string }>,
  show = 2
): string {
  if (items.length === 0) return "Empty list";
  const names = items
    .slice(0, show)
    .map((i) => i.item_name)
    .join(", ");
  return items.length > show
    ? `${names} + ${items.length - show} more`
    : names;
}

const URGENT = "Urgent: ";
const NOTE = " • Note: ";

/** "Urgent" and the note are kept in the list title. */
export function buildListTitle(
  items: Array<{ item_name: string }>,
  urgent: boolean,
  note: string
): string {
  const cleanNote = note.trim();
  return `${urgent ? URGENT : ""}${summarizeItems(items)}${
    cleanNote ? `${NOTE}${cleanNote}` : ""
  }`;
}

/** The name always follows the items, also after one is added later. */
export function describeList(request: MarketRequest): {
  name: string;
  urgent: boolean;
  note: string;
} {
  const items = request.market_request_items ?? [];
  const noteAt = request.title.indexOf(NOTE);
  return {
    name: items.length ? summarizeItems(items) : request.title,
    urgent: /^urgent\b/i.test(request.title),
    note: noteAt === -1 ? "" : request.title.slice(noteAt + NOTE.length),
  };
}

const BRING_HOME_NOTE = "Bring Home: ";

export function buildBringHomeNote(items: MarketRequestItem[]): string {
  return `${BRING_HOME_NOTE}${summarizeItems(items, 5)}`;
}

export function isBringHomeNote(note: string | null): boolean {
  return (note ?? "").startsWith(BRING_HOME_NOTE);
}

/** Calendar day on this phone (saved times are in UTC). */
export function toLocalDay(timestamp: string): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}
