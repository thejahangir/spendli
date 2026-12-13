"use client";

import { useMemo, useState } from "react";
import { BookOpen, Search, Tag } from "lucide-react";
import type { PriceBookEntry } from "@/types/database";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PriceMemoryCardProps {
  entries: PriceBookEntry[];
}

interface GroupedPriceSummary {
  itemName: string;
  unitLabel: string;
  bestPrice: number;
  latestPrice: number;
  bestStore: string | null;
  bestDate: string;
  count: number;
}

export function PriceMemoryCard({ entries }: PriceMemoryCardProps) {
  const [query, setQuery] = useState("");

  const summaries = useMemo(() => {
    const map = new Map<string, GroupedPriceSummary>();
    for (const entry of entries) {
      const key = `${entry.item_name}::${entry.unit_label}`;
      const price = Number(entry.unit_price || 0);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          itemName: entry.item_name,
          unitLabel: entry.unit_label,
          bestPrice: price,
          latestPrice: price,
          bestStore: entry.store_or_note,
          bestDate: entry.recorded_date,
          count: 1,
        });
      } else {
        existing.count += 1;
        if (price < existing.bestPrice) {
          existing.bestPrice = price;
          existing.bestStore = entry.store_or_note;
          existing.bestDate = entry.recorded_date;
        }
      }
    }

    const q = query.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (item) =>
          !q ||
          item.itemName.toLowerCase().includes(q) ||
          (item.bestStore || "").toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [entries, query]);

  return (
    <Card className="bg-[#FFFFFF]">
      <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base text-[#000000]">
              Price Memory
            </CardTitle>
            <p className="text-xs font-normal text-[#000000]/70">
              Check the best past price &amp; shop for any regular item
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#000000]/45" />
          <Input
            placeholder="Search milk, oil, rice, shop name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {summaries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] px-4 py-6 text-center">
            <p className="text-sm font-medium text-[#000000]">
              {entries.length === 0
                ? "No saved prices yet"
                : "No matching items found"}
            </p>
            <p className="mt-1 text-xs font-normal text-[#000000]/70">
              Whenever you add an item with its price and shop/note, Spendli
              remembers the best rate for you here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {summaries.map((item) => (
              <div
                key={`${item.itemName}-${item.unitLabel}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium capitalize text-[#000000]">
                    {item.itemName}{" "}
                    <span className="text-xs font-normal text-[#000000]/70">
                      ({item.unitLabel})
                    </span>
                  </p>
                  <p className="truncate text-[11px] font-normal text-[#000000]/70">
                    {item.bestStore
                      ? `Best at ${item.bestStore}`
                      : "Best saved rate"}{" "}
                    • {formatShortDate(item.bestDate)}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#9e0059]/10 px-2.5 py-1 text-xs font-medium tabular-nums text-[#9e0059]">
                  <Tag className="h-3 w-3" />
                  {formatCurrency(item.bestPrice)}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
