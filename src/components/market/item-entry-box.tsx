"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  parseTypedItem,
  suggestItems,
  toNewItem,
  type HistoryItem,
  type NewItem,
} from "@/lib/market-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ItemEntryBoxProps {
  history: HistoryItem[];
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  /** Return false to keep the typed text, e.g. when saving failed */
  onAdd: (item: NewItem) => boolean | Promise<boolean>;
}

/** Type an item, or tap one of the matching items bought before. */
export function ItemEntryBox({
  history,
  label,
  placeholder,
  autoFocus,
  onAdd,
}: ItemEntryBoxProps) {
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const suggestions = suggestItems(text, history);

  async function add(newItem: NewItem) {
    if (adding || !newItem.item_name) return;
    setAdding(true);
    try {
      if (await onAdd(newItem)) setText("");
    } finally {
      setAdding(false);
    }
  }

  const typed = parseTypedItem(text);

  return (
    <div className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add(toNewItem(typed.name, history, typed.quantity));
        }}
        className="flex gap-2"
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={label}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoComplete="off"
          maxLength={80}
        />
        <Button
          type="submit"
          className="shrink-0 px-4"
          disabled={adding || !typed.name}
        >
          <Plus className="h-4 w-4" />
          {adding ? "Adding..." : "Add"}
        </Button>
      </form>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s.item_name}
              type="button"
              disabled={adding}
              onClick={() =>
                add({ ...s, quantity_label: typed.quantity || s.quantity_label })
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#390099]/40 bg-[#F8F9FA] px-3.5 text-xs font-medium text-[#000000] transition-colors hover:border-[#390099]"
            >
              <Plus className="h-3.5 w-3.5 text-[#390099]" />
              {s.item_name}
              <span className="font-normal text-[#000000]/65">
                {typed.quantity || s.quantity_label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
