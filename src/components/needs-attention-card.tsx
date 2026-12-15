"use client";

import { useState, type ReactNode } from "react";
import { BellRing, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmoothList } from "@/components/ui/collapse";

const COLLAPSED_COUNT = 3;

interface NeedsAttentionCardProps {
  /** Most important first. Only the first few show until "See all" is tapped. */
  items: Array<{ key: string; node: ReactNode }>;
}

export function NeedsAttentionCard({ items }: NeedsAttentionCardProps) {
  const [showAll, setShowAll] = useState(false);
  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-5 w-5 text-[#390099]" />
          Needs Your Attention
        </CardTitle>
        <span className="rounded-full bg-[#390099]/10 px-2.5 py-0.5 text-xs font-medium text-[#390099]">
          {items.length}
        </span>
      </CardHeader>
      <CardContent className="space-y-2.5 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
        <SmoothList all={showAll} className="space-y-2.5">
          {(all) =>
            (all ? items : items.slice(0, COLLAPSED_COUNT)).map((item) => (
              <div key={item.key}>{item.node}</div>
            ))
          }
        </SmoothList>
        {items.length > COLLAPSED_COUNT && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl text-xs font-medium text-[#390099] hover:bg-[#390099]/10"
          >
            {showAll ? "Show less" : `See all (${items.length})`}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </CardContent>
    </Card>
  );
}
