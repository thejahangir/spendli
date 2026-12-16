"use client";

import { useState } from "react";
import { ChevronDown, Plus, RotateCcw } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import type { Trip } from "@/lib/shopping";
import { undoShopping } from "@/lib/shopping-actions";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { Profile, ShoppingItem } from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

interface BoughtSectionProps {
  trips: Trip[];
  members: Profile[];
  meId: string;
  onBuyAgain: (item: ShoppingItem) => void;
  onClear: () => void;
  onRefresh: () => Promise<void>;
}

/** Shopping of the last month, with Undo for a wrong one. */
export function BoughtSection({
  trips,
  members,
  meId,
  onBuyAgain,
  onClear,
  onRefresh,
}: BoughtSectionProps) {
  const [open, setOpen] = useState(false);
  const [undoKey, setUndoKey] = useState<string | null>(null);
  const { saving, error, save } = useSaving();
  if (trips.length === 0) return null;

  const who = (id: string | null) =>
    id === meId
      ? "you"
      : members.find((m) => m.id === id)?.full_name.trim().split(/\s+/)[0];

  return (
    <section aria-label="Bought" className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center justify-between text-left text-base font-medium text-[#000000]"
      >
        Bought in the last month
        <ChevronDown
          className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <Collapse open={open} className="space-y-2">
        <ErrorNote text={error} />
        <ul className="grid grid-cols-1 items-start gap-2.5 md:grid-cols-2">
          {trips.map((trip) => {
            const by = who(trip.by);
            return (
              <li
                key={trip.key}
                className="space-y-2 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 text-sm text-[#000000]">
                    <span className="font-medium tabular-nums">
                      {trip.amount !== null
                        ? formatCurrency(trip.amount)
                        : "No spend"}
                    </span>
                    <span className="text-xs text-[#000000]/75">
                      {" "}
                      • {formatShortDate(trip.day)}
                      {by ? `, by ${by}` : ""}
                    </span>
                  </p>
                  {trip.tripId && undoKey !== trip.key && (
                    <button
                      type="button"
                      onClick={() => setUndoKey(trip.key)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-1 text-xs font-medium text-[#390099]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Undo
                    </button>
                  )}
                </div>
                <Collapse open={undoKey === trip.key && Boolean(trip.tripId)}>
                  <div className="space-y-2 rounded-xl bg-[#F8F9FA] p-3">
                    <p className="text-sm text-[#000000]">
                      {trip.amount !== null
                        ? `${formatCurrency(trip.amount)} goes back to your ${
                            trip.method === "cash" ? "cash" : "bank"
                          }, and these things go back to the basket.`
                        : "These things go back to the basket."}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1"
                        disabled={saving}
                        onClick={() => setUndoKey(null)}
                      >
                        Keep it
                      </Button>
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={saving}
                        onClick={async () => {
                          const id = trip.tripId as string;
                          if (await save(() => undoShopping(id))) {
                            setUndoKey(null);
                            await onRefresh();
                          }
                        }}
                      >
                        {saving ? "Saving..." : "Undo shopping"}
                      </Button>
                    </div>
                  </div>
                </Collapse>
                <div className="flex flex-wrap gap-1.5">
                  {trip.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Buy ${item.item_name} again`}
                      onClick={() => onBuyAgain(item)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#DFE3E8] px-3 text-xs text-[#000000]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#390099]" />
                      {item.item_name}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-[#000000]/75">Tap a thing to buy it again</p>
          <button
            type="button"
            onClick={onClear}
            className="min-h-[44px] shrink-0 px-1 text-xs font-medium text-[#390099]"
          >
            Clear this
          </button>
        </div>
      </Collapse>
    </section>
  );
}
