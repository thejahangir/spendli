import type { BudgetJar } from "@/types/database";

/**
 * The one list of spend categories, their sub categories and items.
 * Add Spend, the evening check-in, bill reading and bill predictions all use it.
 */

export interface SpendItem {
  name: string;
  /** Leave out when a quantity makes no sense, e.g. rent or a phone recharge */
  quantities?: string[];
}

export interface SpendSubCategory {
  name: string;
  items: SpendItem[];
}

export interface SpendCategory {
  label: string;
  icon: string;
  /** Words to look for in a budget name */
  budgetHints: string[];
  subCategories: SpendSubCategory[];
}

const item = (name: string, ...quantities: string[]): SpendItem => ({
  name,
  quantities: quantities.length ? quantities : undefined,
});

export const SPEND_CATEGORIES: SpendCategory[] = [
  {
    label: "Groceries",
    icon: "shopping-basket",
    budgetHints: ["grocer", "kitchen", "food", "vegetable"],
    subCategories: [
      {
        name: "Milk & Dairy",
        items: [
          item("Milk", "500 ml", "1 L", "2 L"),
          item("Curd", "200g", "500g", "1 kg"),
          item("Paneer", "200g", "500g", "1 kg"),
          item("Butter", "100g", "500g"),
          item("Ghee", "500 ml", "1 L"),
        ],
      },
      {
        name: "Vegetables & Fruits",
        items: [
          item("Vegetables", "500g", "1 kg", "2 kg", "5 kg"),
          item("Fruits", "500g", "1 kg", "2 kg"),
        ],
      },
      {
        name: "Kitchen Staples",
        items: [
          item("Rice", "1 kg", "5 kg", "10 kg", "25 kg"),
          item("Atta", "1 kg", "5 kg", "10 kg"),
          item("Dal", "500g", "1 kg", "2 kg"),
          item("Cooking Oil", "1 L", "2 L", "5 L"),
          item("Sugar", "1 kg", "2 kg", "5 kg"),
          item("Tea", "250g", "500g", "1 kg"),
        ],
      },
      {
        name: "Bread, Eggs & Meat",
        items: [
          item("Bread", "1 Pack", "2 Packs"),
          item("Eggs", "6 pcs", "12 pcs", "30 pcs"),
          item("Chicken & Meat", "500g", "1 kg", "2 kg"),
          item("Fish", "500g", "1 kg", "2 kg"),
        ],
      },
      {
        name: "Home Cleaning",
        items: [
          item("Detergent", "500g", "1 kg", "2 kg", "1 L"),
          item("Dishwash", "250g", "500g", "1 L"),
          item("Floor Cleaner", "500 ml", "1 L", "2 L"),
        ],
      },
    ],
  },
  {
    label: "Bills",
    icon: "receipt",
    budgetHints: ["bill", "electric", "utility"],
    subCategories: [
      {
        name: "Home Bills",
        items: [
          item("Electricity Bill"),
          item("Water Bill"),
          item("Gas Cylinder", "1 Cylinder", "2 Cylinders"),
          item("Piped Gas Bill"),
        ],
      },
      {
        name: "Phone, Internet & TV",
        items: [
          item("Mobile Recharge"),
          item("WiFi / Broadband"),
          item("DTH / Cable"),
          item("Netflix & Apps"),
        ],
      },
    ],
  },
  {
    label: "Rent & Home",
    icon: "home",
    budgetHints: ["rent", "house", "maintenance"],
    subCategories: [
      {
        name: "Rent & Home",
        items: [
          item("House Rent"),
          item("Society Maintenance"),
          item("Home Repairs"),
          item("Furniture & Appliances"),
        ],
      },
    ],
  },
  {
    label: "Home Help",
    icon: "sparkles",
    budgetHints: ["maid", "help", "cook"],
    subCategories: [
      {
        name: "Home Help",
        items: [
          item("Maid"),
          item("Cook"),
          item("Driver"),
          item("Watchman"),
          item("Gardener"),
          item("Car Cleaner"),
        ],
      },
    ],
  },
  {
    label: "Medical",
    icon: "heart-pulse",
    budgetHints: ["medical", "health", "doctor", "medicine"],
    subCategories: [
      {
        name: "Medical",
        items: [
          item("Medicines"),
          item("Doctor Visit"),
          item("Lab Test"),
          item("Health Checkup"),
        ],
      },
    ],
  },
  {
    label: "School",
    icon: "graduation-cap",
    budgetHints: ["school", "kid", "tuition", "education"],
    subCategories: [
      {
        name: "School",
        items: [
          item("School Fees"),
          item("Tuition"),
          item("Books & Stationery"),
          item("Uniform"),
          item("School Bus"),
        ],
      },
    ],
  },
  {
    label: "Travel",
    icon: "car",
    budgetHints: ["travel", "fuel", "petrol", "transport"],
    subCategories: [
      {
        name: "Travel",
        items: [
          item("Petrol / Diesel", "1 L", "2 L", "5 L", "10 L"),
          item("Auto / Taxi"),
          item("Bus / Train"),
          item("Parking & Toll"),
          item("Vehicle Service"),
        ],
      },
    ],
  },
  {
    label: "Others",
    icon: "gift",
    budgetHints: ["other", "misc"],
    subCategories: [
      {
        name: "Others",
        items: [
          item("Eating Out"),
          item("Clothes"),
          item("Gifts"),
          item("Fun & Outings"),
          item("Donation"),
        ],
      },
    ],
  },
];

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export function getSpendCategory(label: string): SpendCategory {
  return (
    SPEND_CATEGORIES.find((c) => c.label === label) ??
    SPEND_CATEGORIES[SPEND_CATEGORIES.length - 1]
  );
}

/**
 * Finds an item from the list. A typed name counts too when it contains the
 * item as whole words, so "Amul Milk" is treated like "Milk".
 */
function findItem(subs: SpendSubCategory[], itemName: string) {
  const name = ` ${itemName.trim().toLowerCase()} `;
  const all = subs.flatMap((sub) => sub.items.map((item) => ({ sub, item })));
  return (
    all.find(({ item }) => same(item.name, itemName)) ??
    all.find(({ item }) => name.includes(` ${item.name.toLowerCase()} `)) ??
    null
  );
}

/** Sub category that holds this item, or null when we do not know the item. */
export function findSubCategory(
  category: string,
  itemName: string
): SpendSubCategory | null {
  return (
    findItem(getSpendCategory(category).subCategories, itemName)?.sub ?? null
  );
}

/** Quantities that suit this item. Empty when asking for one makes no sense. */
export function getQuantityOptions(
  category: string,
  itemName: string
): string[] {
  const known = findItem(getSpendCategory(category).subCategories, itemName);
  if (known) return known.item.quantities ?? [];
  // A grocery item typed by hand, e.g. "Besan"
  return category === "Groceries" && itemName.trim()
    ? ["500g", "1 kg", "5 kg", "1 L", "1 Pack"]
    : [];
}

// Checked from top to bottom, so the order matters
const CATEGORY_WORDS: Array<[RegExp, string]> = [
  [/medic|doctor|pharma|health|hospital|clinic|lab test|tablet/, "Medical"],
  [/school|tuition|\bkids?\b|\bfees\b|stationery|uniform|education/, "School"],
  [
    /\bmaid|\bcook\b|home help|house help|driver|watchman|gardener|car (wash|clean)/,
    "Home Help",
  ],
  [
    /grocer|kitchen|\bmilk|dairy|curd|paneer|butter|ghee|bread|\beggs?\b|vegetable|veggies|fruit|\brice\b|\batta\b|\bdal\b|\boil\b|sugar|\btea\b|chicken|\bmeat|\bfish\b|detergent|dishwash|cleaner|cleaning/,
    "Groceries",
  ],
  [/\brent\b|maintenance|society|repair|furniture/, "Rent & Home"],
  [
    /\bbills?\b|electric|water|\bgas\b|cylinder|wi-?fi|broadband|internet|recharge|\bdth\b|cable|netflix|subscription/,
    "Bills",
  ],
  [
    /travel|transport|vehicle|petrol|diesel|fuel|\bauto\b|taxi|\bcab\b|\bbus\b|train|parking|\btoll\b/,
    "Travel",
  ],
];

/**
 * Turns any category name into one from the list above. Covers older names
 * (Milk, Electricity, Rent, Maid, School Fees) and names read from bill photos.
 */
export function toSpendCategory(category: string, itemName = ""): string {
  const exact = SPEND_CATEGORIES.find((c) => same(c.label, category));
  if (exact && exact.label !== "Others") return exact.label;
  for (const text of [category, itemName]) {
    const found = CATEGORY_WORDS.find(([words]) =>
      words.test(text.toLowerCase())
    );
    if (found) return found[1];
  }
  return "Others";
}

/** Best budget for a spend, or "" when none fits (never a random budget). */
export function findBudgetForSpend(
  category: string,
  itemName: string,
  jars: BudgetJar[]
): string {
  // A budget made just for this item wins, e.g. a "Milk" budget for milk
  const name = itemName.trim().toLowerCase();
  const forItem = name
    ? jars.find((jar) => {
        const jarName = jar.name.trim().toLowerCase();
        return jarName.length >= 3 && name.includes(jarName);
      })
    : undefined;
  if (forItem) return forItem.id;

  const match = (hints: string[]) =>
    jars.find((jar) => {
      const jarName = jar.name.toLowerCase();
      return hints.some((hint) => jarName.includes(hint));
    });
  return (
    (
      match(getSpendCategory(category).budgetHints) ??
      match(getSpendCategory("Others").budgetHints)
    )?.id ?? ""
  );
}
