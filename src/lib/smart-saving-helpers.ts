import { createClient } from "@/lib/supabase/client";
import type {
  GoalJar,
  PantryCycle,
  PriceBookEntry,
} from "@/types/database";
import { getTodayIso } from "@/lib/utils";

export function normalizeItemName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    now.setDate(now.getDate() + days);
    return now.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function daysUntilIso(targetIso: string): number {
  const today = new Date(`${getTodayIso()}T00:00:00`).getTime();
  const target = new Date(`${targetIso}T00:00:00`).getTime();
  if (Number.isNaN(target) || Number.isNaN(today)) return 999;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

// Staple pantry cycle defaults
const STAPLE_RULES: Array<{
  pattern: RegExp;
  canonicalName: string;
  defaultDays: number;
  defaultQty: string;
}> = [
  {
    pattern: /(gas cylinder|lpg|cooking gas|cylinder)/i,
    canonicalName: "Cooking Gas Cylinder",
    defaultDays: 30,
    defaultQty: "1 Cylinder",
  },
  {
    pattern: /\brice\b/i,
    canonicalName: "Rice Bag",
    defaultDays: 30,
    defaultQty: "15 kg",
  },
  {
    pattern: /(cooking oil|mustard oil|sunflower oil|\boil\b)/i,
    canonicalName: "Cooking Oil",
    defaultDays: 28,
    defaultQty: "5 L",
  },
  {
    pattern: /(atta|wheat flour|flour)/i,
    canonicalName: "Atta / Wheat Flour",
    defaultDays: 25,
    defaultQty: "10 kg",
  },
  {
    pattern: /(detergent|surf|washing powder|laundry)/i,
    canonicalName: "Laundry Detergent",
    defaultDays: 25,
    defaultQty: "1 Pack",
  },
  {
    pattern: /(dishwash|vim|utensil)/i,
    canonicalName: "Dishwash Gel",
    defaultDays: 28,
    defaultQty: "1 Pack",
  },
  {
    pattern: /\bsugar\b/i,
    canonicalName: "Sugar",
    defaultDays: 21,
    defaultQty: "2 kg",
  },
  {
    pattern: /(\btea\b|chai patti)/i,
    canonicalName: "Tea Leaves",
    defaultDays: 25,
    defaultQty: "500g",
  },
];

/** Updates refill reminders. Returns a function that puts them back (used by Undo). */
export async function syncPantryCyclesFromPurchase(params: {
  householdId: string;
  itemNames: Array<{ name: string; quantity?: string }>;
  boughtDate?: string;
}): Promise<() => Promise<void>> {
  const boughtDate = params.boughtDate || getTodayIso();
  const supabase = createClient();
  const undoSteps: Array<() => Promise<void>> = [];

  for (const raw of params.itemNames) {
    const match = STAPLE_RULES.find((r) => r.pattern.test(raw.name));
    if (!match) continue;

    const { data: existing } = await supabase
      .from("pantry_cycles")
      .select("*")
      .eq("household_id", params.householdId)
      .ilike("item_name", match.canonicalName)
      .maybeSingle();

    const prev = existing as PantryCycle | null;
    if (prev) {
      const prevTime = new Date(`${prev.last_bought_date}T00:00:00`).getTime();
      const curTime = new Date(`${boughtDate}T00:00:00`).getTime();
      const elapsedDays =
        !Number.isNaN(prevTime) && !Number.isNaN(curTime)
          ? Math.round((curTime - prevTime) / (1000 * 60 * 60 * 24))
          : 0;

      const avgDays =
        elapsedDays >= 5 && elapsedDays <= 90
          ? Math.round((prev.average_days_between_orders + elapsedDays) / 2)
          : prev.average_days_between_orders;

      const nextExpected = addDaysIso(boughtDate, avgDays);
      await supabase
        .from("pantry_cycles")
        .update({
          average_days_between_orders: avgDays,
          last_bought_date: boughtDate,
          next_expected_date: nextExpected,
          default_quantity: raw.quantity || prev.default_quantity,
        })
        .eq("id", prev.id);
      undoSteps.push(async () => {
        await supabase
          .from("pantry_cycles")
          .update({
            average_days_between_orders: prev.average_days_between_orders,
            last_bought_date: prev.last_bought_date,
            next_expected_date: prev.next_expected_date,
            default_quantity: prev.default_quantity,
          })
          .eq("id", prev.id);
      });
    } else {
      const { data: created } = await supabase.from("pantry_cycles").insert({
        household_id: params.householdId,
        item_name: match.canonicalName,
        average_days_between_orders: match.defaultDays,
        last_bought_date: boughtDate,
        next_expected_date: addDaysIso(boughtDate, match.defaultDays),
        default_quantity: raw.quantity || match.defaultQty,
      }).select("id").maybeSingle();
      if (created) {
        undoSteps.push(async () => {
          await supabase.from("pantry_cycles").delete().eq("id", created.id);
        });
      }
    }
  }

  return async () => {
    for (const undo of undoSteps) await undo();
  };
}

export function getUpcomingRefillItems(cycles: PantryCycle[]): PantryCycle[] {
  return cycles
    .filter((c) => daysUntilIso(c.next_expected_date) <= 3)
    .sort((a, b) => a.next_expected_date.localeCompare(b.next_expected_date));
}

// Price Book Helpers
export async function recordPriceBookEntry(params: {
  /** Pass an id to be able to remove this entry later (used by Undo) */
  id?: string;
  householdId: string;
  itemName: string;
  unitLabel: string;
  unitPrice: number;
  storeOrNote?: string | null;
  recordedDate?: string;
}) {
  if (!Number.isFinite(params.unitPrice) || params.unitPrice <= 0) return;
  const cleanName = normalizeItemName(params.itemName);
  if (!cleanName) return;

  const supabase = createClient();
  await supabase.from("price_book_entries").insert({
    ...(params.id ? { id: params.id } : {}),
    household_id: params.householdId,
    item_name: cleanName,
    unit_label: params.unitLabel.trim() || "1 Pack",
    unit_price: Math.round(params.unitPrice * 100) / 100,
    store_or_note: params.storeOrNote?.trim() || null,
    recorded_date: params.recordedDate || getTodayIso(),
  });
}

export interface PriceComparisonResult {
  tone: "good" | "high" | "neutral";
  badgeText: string;
  averagePrice: number;
  bestPrice: number;
  bestStore: string | null;
}

export function compareItemPrice(
  entries: PriceBookEntry[],
  itemName: string,
  currentPrice: number,
  unitLabel?: string
): PriceComparisonResult | null {
  const cleanName = normalizeItemName(itemName);
  if (!cleanName || !Number.isFinite(currentPrice) || currentPrice <= 0) {
    return null;
  }

  const matching = entries.filter((e) => {
    const sameItem =
      e.item_name === cleanName ||
      e.item_name.includes(cleanName) ||
      cleanName.includes(e.item_name);
    if (!sameItem) return false;
    if (unitLabel) {
      return e.unit_label.toLowerCase() === unitLabel.toLowerCase();
    }
    return true;
  });

  if (matching.length === 0) return null;

  const avg =
    matching.reduce((sum, e) => sum + Number(e.unit_price || 0), 0) /
    matching.length;
  let best = matching[0];
  for (const e of matching) {
    if (Number(e.unit_price) < Number(best.unit_price)) best = e;
  }

  const diff = Math.round(currentPrice - avg);
  if (diff <= -5) {
    return {
      tone: "good",
      badgeText: `Good Price (₹${Math.abs(diff)} cheaper than usual)`,
      averagePrice: Math.round(avg),
      bestPrice: Number(best.unit_price),
      bestStore: best.store_or_note,
    };
  }
  if (diff >= 5) {
    return {
      tone: "high",
      badgeText: `Price Jump (₹${diff} higher than usual)`,
      averagePrice: Math.round(avg),
      bestPrice: Number(best.unit_price),
      bestStore: best.store_or_note,
    };
  }

  return {
    tone: "neutral",
    badgeText: `Normal Price (~₹${Math.round(avg)} usual)`,
    averagePrice: Math.round(avg),
    bestPrice: Number(best.unit_price),
    bestStore: best.store_or_note,
  };
}

// Goal Jar Monthly Save Calculator
export function calculateSuggestedMonthlySave(jar: Pick<GoalJar, "target_amount" | "saved_amount" | "target_date">): number {
  const remaining = Math.max(0, Number(jar.target_amount) - Number(jar.saved_amount || 0));
  if (remaining <= 0) return 0;

  const now = new Date();
  const target = new Date(`${jar.target_date}T00:00:00`);
  if (Number.isNaN(target.getTime())) return Math.ceil(remaining);

  const monthsDiff =
    (target.getFullYear() - now.getFullYear()) * 12 +
    (target.getMonth() - now.getMonth());
  const monthsRemaining = Math.max(1, monthsDiff);
  return Math.ceil(remaining / monthsRemaining);
}
