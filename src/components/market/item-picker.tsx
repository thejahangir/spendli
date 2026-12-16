"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import type { PriceBookEntry } from "@/types/database";
import { getCategoryTheme } from "@/lib/category-theme";
import {
  MARKET_CATEGORIES,
  sameItem,
  toNewItem,
  type DraftItem,
  type HistoryItem,
  type NewItem,
} from "@/lib/market-list";
import { CategoryIcon } from "@/components/category-icon";
import { QuantityPicker } from "@/components/market/quantity-picker";
import { Collapse } from "@/components/ui/collapse";

interface ItemPickerProps {
  items: DraftItem[];
  history: HistoryItem[];
  priceBookEntries: PriceBookEntry[];
  onToggle: (item: NewItem) => void;
  onQuantityChange: (id: string, quantity: string) => void;
}

/** One compact panel: category icons, a line of groups, then item chips. */
export function ItemPicker({
  items,
  history,
  priceBookEntries,
  onToggle,
  onQuantityChange,
}: ItemPickerProps) {
  const [categoryName, setCategoryName] = useState(MARKET_CATEGORIES[0].name);
  // Remembers the last group opened in each category
  const [subNames, setSubNames] = useState<Record<string, string>>({});
  const [quantityFor, setQuantityFor] = useState<string | null>(null);

  const category =
    MARKET_CATEGORIES.find((c) => c.name === categoryName) ??
    MARKET_CATEGORIES[0];
  const sub =
    category.subCategories.find((s) => s.name === subNames[category.name]) ??
    category.subCategories[0];

  // Keep the chosen group in view, also when its category is opened again
  const groupRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = groupRowRef.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosen) return;
    row.scrollTo({
      left: chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [sub.name]);

  const countIn = (subName: string) =>
    items.filter((i) => i.category === subName).length;
  const findAdded = (name: string) =>
    items.find((i) => sameItem(i.item_name, name));
  // Only shown while its item is in the list and on screen
  const quantityItem =
    quantityFor && sub.items.some((i) => i.name === quantityFor)
      ? findAdded(quantityFor)
      : undefined;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple">
      <div className="grid grid-cols-5 border-b border-[#DFE3E8] bg-[#F8F9FA]">
        {MARKET_CATEGORIES.map((c) => {
          const active = c.name === category.name;
          const theme = getCategoryTheme(c.name);
          const count = c.subCategories.reduce(
            (sum, s) => sum + countIn(s.name),
            0
          );
          return (
            <button
              key={c.name}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCategoryName(c.name);
                setQuantityFor(null);
              }}
              className={`relative flex min-h-[60px] flex-col items-center gap-1 px-0.5 pb-2 pt-2.5 text-center text-[#000000] transition-colors ${
                active ? "bg-[#FFFFFF]" : "hover:bg-[#FFFFFF]"
              }`}
            >
              <span className="relative">
                <CategoryIcon
                  name={c.icon}
                  className={`h-5 w-5 ${theme.textClass}`}
                />
                {count > 0 && (
                  <span className="absolute -right-3 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9e0059] px-1 text-[10px] font-medium leading-none text-[#FFFFFF]">
                    {count}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-tight sm:text-xs ${
                  active ? "font-semibold" : "font-medium opacity-75"
                }`}
              >
                {c.name}
              </span>
              {active && (
                <span
                  aria-hidden
                  className={`absolute inset-x-2 bottom-0 h-[3px] rounded-t-full ${theme.solidBgClass}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {category.subCategories.length > 1 && (
        <div
          ref={groupRowRef}
          // The faded edge shows that there is more to swipe to
          className="no-scrollbar relative flex gap-1 overflow-x-auto px-2 pr-10 pt-2 [mask-image:linear-gradient(to_right,#000_86%,transparent)] sm:flex-wrap sm:pr-2 sm:[mask-image:none]"
        >
          {category.subCategories.map((s) => {
            const active = s.name === sub.name;
            const count = countIn(s.name);
            return (
              <button
                key={s.name}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSubNames((prev) => ({ ...prev, [category.name]: s.name }));
                  setQuantityFor(null);
                }}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#390099]/10 text-[#390099]"
                    : "text-[#000000] hover:bg-[#F8F9FA]"
                }`}
              >
                {s.name}
                {count > 0 && (
                  <span className="text-[#9e0059]">({count})</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2 p-3">
        {sub.items.map(({ name }) => {
          const added = findAdded(name);
          const usual = toNewItem(name, history);
          if (!added) {
            return (
              <button
                key={name}
                type="button"
                aria-pressed={false}
                onClick={() => onToggle(usual)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] pl-2.5 pr-3 text-[13px] font-medium text-[#000000] transition-colors hover:border-[#9e0059]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[#390099]" />
                {name}
              </button>
            );
          }
          const open = quantityItem?.id === added.id;
          return (
            <span
              key={name}
              className="inline-flex min-h-[40px] items-stretch overflow-hidden rounded-full bg-[#9e0059] text-[13px] font-medium text-[#FFFFFF]"
            >
              <button
                type="button"
                aria-pressed
                aria-label={`Remove ${name}`}
                onClick={() => onToggle(usual)}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-2"
              >
                <Check className="h-3.5 w-3.5 shrink-0" />
                {name}
              </button>
              <button
                type="button"
                aria-expanded={open}
                aria-label={`Change quantity for ${name}: ${added.quantity_label}`}
                onClick={() => setQuantityFor(open ? null : name)}
                className="inline-flex items-center gap-1 border-l border-white/30 bg-white/15 pl-2 pr-2.5 text-xs"
              >
                {added.quantity_label}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    open ? "rotate-180" : ""
                  }`}
                />
              </button>
            </span>
          );
        })}
      </div>

      <Collapse open={Boolean(quantityItem)}>
        {quantityItem && (
          <div className="space-y-2 border-t border-[#DFE3E8] bg-[#F8F9FA] p-3">
            <p className="text-xs font-medium text-[#000000]">
              How much {quantityItem.item_name}?
            </p>
            <QuantityPicker
              key={quantityItem.id}
              itemName={quantityItem.item_name}
              category={quantityItem.category}
              value={quantityItem.quantity_label}
              priceBookEntries={priceBookEntries}
              onChange={(quantity) => onQuantityChange(quantityItem.id, quantity)}
            />
          </div>
        )}
      </Collapse>
    </div>
  );
}
