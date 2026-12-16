"use client";

import { useState } from "react";
import { Check, Plus, StickyNote, Trash2 } from "lucide-react";
import type {
  MarketRequest,
  MarketRequestItem,
  Profile,
} from "@/types/database";
import {
  describeList,
  MARKET_SUB_CATEGORIES,
  toLocalDay,
  toMarketCategory,
  type HistoryItem,
  type NewItem,
} from "@/lib/market-list";
import { formatShortDate, getTodayIso } from "@/lib/utils";
import { ItemEntryBox } from "@/components/market/item-entry-box";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";

interface OpenListCardProps {
  request: MarketRequest;
  profile: Profile;
  members: Profile[];
  history: HistoryItem[];
  onToggleItem: (request: MarketRequest, item: MarketRequestItem) => void;
  onAddItem: (request: MarketRequest, item: NewItem) => Promise<boolean>;
  onDelete: (request: MarketRequest) => void;
  onDone: (request: MarketRequest) => void;
}

function ItemRow({
  item,
  onToggle,
}: {
  item: MarketRequestItem;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={item.is_bought}
      onClick={onToggle}
      className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
        item.is_bought
          ? "border-[#008000]/30 bg-[#008000]/5"
          : "border-[#DFE3E8] bg-[#F8F9FA] hover:border-[#390099]"
      }`}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
          item.is_bought
            ? "border-[#008000] bg-[#008000] text-[#FFFFFF]"
            : "border-[#919EAB] bg-[#FFFFFF]"
        }`}
      >
        {item.is_bought && <Check className="h-4 w-4" />}
      </span>
      <span
        className={`min-w-0 flex-1 break-words text-base font-medium text-[#000000] ${
          item.is_bought ? "line-through opacity-70" : ""
        }`}
      >
        {item.item_name}
      </span>
      <span className="shrink-0 text-sm font-medium text-[#000000]">
        {item.quantity_label}
      </span>
    </button>
  );
}

export function OpenListCard({
  request,
  profile,
  members,
  history,
  onToggleItem,
  onAddItem,
  onDelete,
  onDone,
}: OpenListCardProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const items = request.market_request_items ?? [];
  const toBuy = items.filter((i) => !i.is_bought);
  const picked = items.filter((i) => i.is_bought);
  const { name, urgent, note } = describeList(request);

  const firstName = (id: string) =>
    id === profile.id
      ? "you"
      : (members.find((m) => m.id === id)?.full_name.split(" ")[0] ?? "family");
  const forMe = request.assigned_to === profile.id;
  const day = toLocalDay(request.created_at);
  const dayLabel = day === getTodayIso() ? "Today" : formatShortDate(day);

  const groups = MARKET_SUB_CATEGORIES.map((category) => ({
    name: category.name,
    items: toBuy.filter(
      (i) => toMarketCategory(i.category, i.item_name) === category.name
    ),
  })).filter((g) => g.items.length > 0);

  async function addItem(newItem: NewItem) {
    setAddError(null);
    const added = await onAddItem(request, newItem);
    if (!added) setAddError("Could not add. Please try again.");
    return added;
  }

  return (
    <Card tint={urgent ? "red" : "purple"} className={urgent ? "border-[#ff0054]/50" : undefined}>
      <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            {(urgent || forMe) && (
              <div className="flex flex-wrap gap-2 pb-1">
                {urgent && (
                  <span className="rounded-full bg-[#ff0054] px-2.5 py-0.5 text-xs font-medium text-[#FFFFFF]">
                    Urgent
                  </span>
                )}
                {forMe && (
                  <span className="rounded-full bg-[#390099]/10 px-2.5 py-0.5 text-xs font-medium text-[#390099]">
                    For you
                  </span>
                )}
              </div>
            )}
            <CardTitle className="break-words text-base sm:text-lg">
              {name}
            </CardTitle>
            <p className="text-xs text-[#000000]/75">
              {dayLabel} • From {firstName(request.created_by)} • For{" "}
              {request.assigned_to ? firstName(request.assigned_to) : "anyone"}
            </p>
          </div>
          {request.created_by === profile.id && (
            <button
              type="button"
              aria-label={`Delete list: ${name}`}
              onClick={() => onDelete(request)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/60 transition-colors hover:bg-[#F8F9FA] hover:text-[#000000]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {note && (
          <p className="!mt-3 flex items-start gap-2 rounded-xl bg-[#390099]/5 px-3 py-2 text-sm font-medium text-[#000000]">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-[#390099]" />
            <span className="min-w-0 break-words">{note}</span>
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
        {groups.map((group) => (
          <div key={group.name} className="space-y-2">
            <p className="text-xs font-medium text-[#000000]/75">
              {group.name}
            </p>
            {group.items.map((it) => (
              <ItemRow
                key={it.id}
                item={it}
                onToggle={() => onToggleItem(request, it)}
              />
            ))}
          </div>
        ))}
        {items.length > 0 && toBuy.length === 0 && (
          <p className="text-sm font-medium text-[#008000]">
            Everything is picked up!
          </p>
        )}

        <Collapse open={addOpen}>
          <div className="space-y-2">
            <ItemEntryBox
              history={history}
              label="Add an item to this list"
              placeholder="Type the item"
              autoFocus
              onAdd={addItem}
            />
            {addError && (
              <p role="alert" className="text-xs font-medium text-[#ff0054]">
                {addError}
              </p>
            )}
          </div>
        </Collapse>
        <Collapse open={!addOpen}>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#919EAB] text-sm font-medium text-[#390099] transition-colors hover:bg-[#390099]/5"
          >
            <Plus className="h-4 w-4" />
            Add item
          </button>
        </Collapse>

        {picked.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#008000]">
              Picked up ({picked.length})
            </p>
            {picked.map((it) => (
              <ItemRow
                key={it.id}
                item={it}
                onToggle={() => onToggleItem(request, it)}
              />
            ))}
          </div>
        )}

        {items.length > 0 && (
          <div
            // Always in reach on phones once shopping has started
            className={
              picked.length > 0
                ? "sticky bottom-[108px] z-10 md:static"
                : undefined
            }
          >
            <Button
              type="button"
              size="lg"
              onClick={() => onDone(request)}
              className="w-full shadow-[0_10px_24px_-6px_rgba(57,0,153,0.5)] md:shadow-sm"
            >
              <Check className="h-5 w-5" />
              Done • {picked.length} of {items.length} picked up
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
