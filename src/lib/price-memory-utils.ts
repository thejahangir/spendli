import type { PriceBookEntry } from "@/types/database";

export interface GroupedPriceSummary {
  key: string;
  itemName: string;
  unitLabel: string;
  bestPrice: number;
  latestPrice: number;
  avgPrice: number;
  maxPrice: number;
  bestStore: string | null;
  latestStore: string | null;
  bestDate: string;
  latestDate: string;
  count: number;
  trend: "deal" | "spike" | "steady";
  savingsPotential: number;
}

const GENERIC_STORE_PATTERNS = new Set([
  "evening market run",
  "morning market run",
  "market run",
  "market list",
  "bring home",
  "family market",
]);

export function normalizePriceUnit(raw: string | null | undefined): string {
  const cleaned = (raw || "").trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned === "1") return "1 Unit";

  const match = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|l|ltr|ltrs|ml|pack|packs|pkt|pkts|dozen|doz|pc|pcs|unit|units)$/i
  );
  if (!match) return cleaned;

  const num = match[1];
  const unit = match[2].toLowerCase();

  if (unit === "kg" || unit === "kgs") return `${num} kg`;
  if (unit === "g" || unit === "gm" || unit === "gms") return `${num}g`;
  if (unit === "l" || unit === "ltr" || unit === "ltrs") return `${num} L`;
  if (unit === "ml") return `${num} ml`;
  if (unit === "pack" || unit === "pkt") return `${num} Pack`;
  if (unit === "packs" || unit === "pkts") return `${num} Packs`;
  if (unit === "dozen" || unit === "doz") return `${num} Dozen`;
  if (unit === "unit" || unit === "units") {
    return `${num} ${Number(num) === 1 ? "Unit" : "Units"}`;
  }
  return `${num} pcs`;
}

export function cleanStoreNote(
  storeOrNote: string | null | undefined,
  itemName: string
): string | null {
  const raw = (storeOrNote || "").trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();
  const cleanItem = itemName.trim().toLowerCase();
  if (GENERIC_STORE_PATTERNS.has(lower)) return null;
  if (lower === cleanItem) return null;

  return raw;
}

function formatInrCompact(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

export function groupPriceBookEntries(
  entries: PriceBookEntry[]
): GroupedPriceSummary[] {
  const buckets = new Map<
    string,
    {
      itemName: string;
      unitLabel: string;
      rows: Array<{
        price: number;
        store: string | null;
        date: string;
        stamp: string;
      }>;
    }
  >();

  for (const entry of entries) {
    const cleanName = entry.item_name.trim().toLowerCase();
    if (!cleanName) continue;

    const unitLabel = normalizePriceUnit(entry.unit_label);
    const key = `${cleanName}::${unitLabel.toLowerCase()}`;
    const price = Number(entry.unit_price || 0);
    if (!Number.isFinite(price) || price <= 0) continue;

    const row = {
      price,
      store: cleanStoreNote(entry.store_or_note, cleanName),
      date: entry.recorded_date,
      stamp: `${entry.recorded_date}_${entry.created_at || ""}`,
    };

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        itemName: cleanName,
        unitLabel,
        rows: [row],
      });
    } else {
      existing.rows.push(row);
    }
  }

  const results: GroupedPriceSummary[] = [];
  for (const [key, bucket] of buckets.entries()) {
    const sortedByDate = [...bucket.rows].sort((a, b) =>
      b.stamp.localeCompare(a.stamp)
    );
    const latest = sortedByDate[0];

    let best = bucket.rows[0];
    let maxPrice = bucket.rows[0].price;
    let sum = 0;

    for (const r of bucket.rows) {
      sum += r.price;
      if (r.price < best.price) best = r;
      if (r.price > maxPrice) maxPrice = r.price;
    }

    const avgPrice = Math.round(sum / bucket.rows.length);
    const savingsPotential = Math.max(0, Math.round(maxPrice - best.price));

    let trend: "deal" | "spike" | "steady" = "steady";
    if (
      bucket.rows.length > 1 &&
      latest.price > best.price &&
      (latest.price - best.price >= 10 || latest.price >= best.price * 1.12)
    ) {
      trend = "spike";
    } else if (
      bucket.rows.length > 1 &&
      latest.price <= best.price &&
      maxPrice - best.price >= 10
    ) {
      trend = "deal";
    }

    results.push({
      key,
      itemName: bucket.itemName,
      unitLabel: bucket.unitLabel,
      bestPrice: Math.round(best.price),
      latestPrice: Math.round(latest.price),
      avgPrice,
      maxPrice: Math.round(maxPrice),
      bestStore: best.store,
      latestStore: latest.store,
      bestDate: best.date,
      latestDate: latest.date,
      count: bucket.rows.length,
      trend,
      savingsPotential,
    });
  }

  return results.sort((a, b) => {
    const scoreA =
      (a.savingsPotential > 0 ? 10 : 0) + a.count * 2 + (a.unitLabel === "1 Unit" ? -3 : 0);
    const scoreB =
      (b.savingsPotential > 0 ? 10 : 0) + b.count * 2 + (b.unitLabel === "1 Unit" ? -3 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.latestDate.localeCompare(a.latestDate);
  });
}

export function buildLocalPriceWhisper(
  summaries: GroupedPriceSummary[]
): string {
  if (summaries.length === 0) {
    return "Save item prices while adding spends — Spendli will spotlight deals and price jumps here.";
  }

  const biggestGap = [...summaries].sort(
    (a, b) => b.savingsPotential - a.savingsPotential
  )[0];

  if (biggestGap && biggestGap.savingsPotential >= 15) {
    const itemTitle =
      biggestGap.itemName.charAt(0).toUpperCase() +
      biggestGap.itemName.slice(1);
    if (biggestGap.trend === "deal") {
      return `${itemTitle} (${biggestGap.unitLabel}) dropped to ${formatInrCompact(
        biggestGap.bestPrice
      )} — ₹${biggestGap.savingsPotential} below your highest rate.`;
    }
    return `${itemTitle} (${biggestGap.unitLabel}) ranged from ${formatInrCompact(
      biggestGap.bestPrice
    )} to ${formatInrCompact(biggestGap.maxPrice)} — compare before buying.`;
  }

  const top = summaries[0];
  const topTitle = top.itemName.charAt(0).toUpperCase() + top.itemName.slice(1);
  return `Tracking ${summaries.length} items • Best saved rate for ${topTitle} (${top.unitLabel}) is ${formatInrCompact(
    top.bestPrice
  )}.`;
}

export function buildLocalRateVerdict(
  summaries: GroupedPriceSummary[],
  queryText: string
): {
  verdict: string;
  tone: "good" | "high" | "neutral";
  matchedKey: string | null;
} {
  const q = queryText.trim().toLowerCase();
  if (!q || summaries.length === 0) {
    return {
      verdict: buildLocalPriceWhisper(summaries),
      tone: "neutral",
      matchedKey: null,
    };
  }

  const numMatch = q.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i);
  const quotedPrice = numMatch ? Number(numMatch[1]) : null;

  const words = q
    .replace(/(?:₹|rs\.?|inr)\s*\d+(?:\.\d+)?/gi, "")
    .replace(/\b\d+(?:\.\d+)?\b/g, "")
    .split(/[\s,?!]+/)
    .filter((w) => w.length >= 2 && !["is", "for", "good", "fair", "price", "rate", "ok", "today"].includes(w));

  const matched =
    summaries.find((s) =>
      words.some(
        (w) => s.itemName.includes(w) || w.includes(s.itemName)
      )
    ) ||
    summaries.find(
      (s) => s.itemName.includes(q) || (s.bestStore || "").toLowerCase().includes(q)
    );

  if (!matched) {
    return {
      verdict:
        "No exact match in your Price Memory yet — save this buy once and Spendli will track its fair rate next time.",
      tone: "neutral",
      matchedKey: null,
    };
  }

  const title =
    matched.itemName.charAt(0).toUpperCase() + matched.itemName.slice(1);

  if (quotedPrice && Number.isFinite(quotedPrice) && quotedPrice > 0) {
    const diffFromBest = Math.round(quotedPrice - matched.bestPrice);
    if (diffFromBest <= 0) {
      return {
        verdict: `Great buy! ${formatInrCompact(quotedPrice)} beats or matches your best saved rate (${formatInrCompact(
          matched.bestPrice
        )}) for ${title} (${matched.unitLabel}).`,
        tone: "good",
        matchedKey: matched.key,
      };
    }
    if (diffFromBest <= Math.max(5, Math.round(matched.bestPrice * 0.08))) {
      return {
        verdict: `Fair rate for ${title} (${matched.unitLabel}) — close to your average of ${formatInrCompact(
          matched.avgPrice
        )} (best was ${formatInrCompact(matched.bestPrice)}).`,
        tone: "neutral",
        matchedKey: matched.key,
      };
    }
    return {
      verdict: `Price jump alert: ${formatInrCompact(quotedPrice)} is ${formatInrCompact(
        diffFromBest
      )} above your best saved rate of ${formatInrCompact(
        matched.bestPrice
      )} for ${title} (${matched.unitLabel}).`,
      tone: "high",
      matchedKey: matched.key,
    };
  }

  if (matched.trend === "spike") {
    return {
      verdict: `${title} (${matched.unitLabel}) was bought at ${formatInrCompact(
        matched.latestPrice
      )} recently, up from your best rate of ${formatInrCompact(
        matched.bestPrice
      )}${matched.bestStore ? ` at ${matched.bestStore}` : ""}.`,
      tone: "high",
      matchedKey: matched.key,
    };
  }

  return {
    verdict: `Your best rate for ${title} (${matched.unitLabel}) is ${formatInrCompact(
      matched.bestPrice
    )}${matched.bestStore ? ` at ${matched.bestStore}` : ""} (usual avg ${formatInrCompact(
      matched.avgPrice
    )} across ${matched.count} ${matched.count === 1 ? "buy" : "buys"}).`,
    tone: "good",
    matchedKey: matched.key,
  };
}
