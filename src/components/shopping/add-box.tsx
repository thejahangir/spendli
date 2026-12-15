"use client";

import { useRef, useState } from "react";
import { Clock, Mic, Plus, Square, X, Zap } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createRecordId } from "@/lib/add-spend-helpers";
import { useListening } from "@/lib/ask-spendli/use-voice";
import {
  getUsualItems,
  sameItem,
  suggestItems,
  toNewItem,
  type HistoryItem,
  type NewItem,
} from "@/lib/market-list";
import { readItems, splitQuantity, stateOf } from "@/lib/shopping";
import { addShoppingItems, changeShoppingItem } from "@/lib/shopping-actions";
import { getUpcomingRefillItems } from "@/lib/smart-saving-helpers";
import type { PantryCycle, Profile, ShoppingItem } from "@/types/database";

interface AddBoxProps {
  householdId: string;
  profile: Profile;
  items: ShoppingItem[];
  history: HistoryItem[];
  pantryCycles: PantryCycle[];
  onAdded: (items: NewItem[], urgent: boolean) => void;
  onRefresh: () => Promise<void>;
}

const MAX_CHIPS = 8;

/** Type, speak or tap to add. Things already on the list are never doubled. */
export function AddBox({
  householdId,
  profile,
  items,
  history,
  pantryCycles,
  onAdded,
  onRefresh,
}: AddBoxProps) {
  const [text, setText] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [repeats, setRepeats] = useState<
    Array<{ old: ShoppingItem; quantity?: string }>
  >([]);
  const { saving, error, setError, save } = useSaving();
  const voice = useListening("en-IN", (heard) => setText(heard), setError);
  // Ids stay the same when a failed save is tried again
  const idsRef = useRef(new Map<string, string>());

  const toBuy = items.filter((i) => stateOf(i) === "to-buy");
  const onList = (name: string) =>
    toBuy.find((i) => sameItem(i.item_name, name));

  const refills = getUpcomingRefillItems(pantryCycles).map((c) =>
    toNewItem(c.item_name, history, c.default_quantity || undefined)
  );
  const chips = [
    ...refills.map((item) => ({ item, low: true })),
    ...getUsualItems(history)
      .filter((u) => !refills.some((r) => sameItem(r.item_name, u.item_name)))
      .map((item) => ({ item, low: false })),
  ]
    .filter((c) => !onList(c.item.item_name))
    .slice(0, MAX_CHIPS);
  const typed = splitQuantity(text);
  const isMany = /[,;\n]|\s(and|aur|plus)\s/i.test(text);
  const suggestions = isMany ? [] : suggestItems(typed.name, history);

  async function add(
    list: Array<NewItem & { hasQuantity?: boolean }>,
    clearText: boolean
  ) {
    if (!list.length) return;
    voice.stop();
    const fresh = list.filter((it) => !onList(it.item_name));
    const found = list.flatMap((it) => {
      const old = onList(it.item_name);
      return old
        ? [{ old, quantity: it.hasQuantity ? it.quantity_label : undefined }]
        : [];
    });
    if (fresh.length) {
      const withIds = fresh.map((it) => {
        const key = it.item_name.toLowerCase();
        const id = idsRef.current.get(key) ?? createRecordId();
        idsRef.current.set(key, id);
        return { ...it, id };
      });
      const ok = await save(() =>
        addShoppingItems(householdId, profile.id, withIds, urgent)
      );
      if (!ok) return;
      idsRef.current.clear();
      onAdded(fresh, urgent);
    }
    setRepeats(found);
    if (clearText) setText("");
    setUrgent(false);
    if (fresh.length) await onRefresh();
  }

  async function changeQuantity(old: ShoppingItem, quantity: string) {
    const ok = await save(() =>
      changeShoppingItem(old.id, { quantity_label: quantity })
    );
    if (!ok) return;
    setRepeats((now) => now.filter((r) => r.old.id !== old.id));
    await onRefresh();
  }

  const chipClass =
    "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] transition-colors hover:border-[#9e0059] disabled:opacity-60";

  return (
    <Card>
      <CardContent className="space-y-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(readItems(text, history), true);
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <Input
              id="shopping-item-input"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              aria-label="What do we need?"
              placeholder={
                voice.listening ? "Listening..." : "Milk, 2 kg onion, 6 eggs"
              }
              autoComplete="off"
              maxLength={300}
              className={voice.supported ? "pr-12" : undefined}
            />
            {voice.supported && (
              <button
                type="button"
                aria-label={voice.listening ? "Stop listening" : "Speak the items"}
                onClick={voice.listening ? voice.stop : voice.start}
                className={`absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl ${
                  voice.listening ? "text-[#9e0059]" : "text-[#390099]"
                }`}
              >
                {voice.listening ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>
            )}
          </div>
          <Button
            type="submit"
            className="shrink-0 px-4"
            disabled={saving || !text.trim()}
          >
            <Plus className="h-4 w-4" />
            {saving ? "Adding..." : "Add"}
          </Button>
        </form>

        {text.trim() && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={urgent}
              onClick={() => setUrgent((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium ${
                urgent
                  ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                  : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000]"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Urgent
            </button>
            {suggestions.map((s) => (
              <button
                key={s.item_name}
                type="button"
                disabled={saving}
                onClick={() =>
                  add(
                    [
                      {
                        ...s,
                        quantity_label: typed.quantity || s.quantity_label,
                        hasQuantity: Boolean(typed.quantity),
                      },
                    ],
                    true
                  )
                }
                className={chipClass}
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

        <ErrorNote text={error} />

        {repeats.map(({ old, quantity }) => {
          return (
            <div
              key={old.id}
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#390099]/30 bg-[#390099]/5 py-1 pl-3 pr-1 text-sm text-[#000000]"
            >
              <p className="min-w-0 flex-1 py-2">
                {old.item_name} is already on the list
                {old.quantity_label ? ` (${old.quantity_label.replace(/ /g, "\u00a0")})` : ""}.
              </p>
              {quantity && quantity !== old.quantity_label && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => changeQuantity(old, quantity)}
                  className="min-h-[44px] shrink-0 rounded-xl px-2 text-xs font-medium text-[#390099]"
                >
                  Make it {quantity}
                </button>
              )}
              <button
                type="button"
                aria-label="Close message"
                onClick={() =>
                  setRepeats((now) => now.filter((r) => r.old.id !== old.id))
                }
                className="inline-flex h-11 w-9 shrink-0 items-center justify-center text-[#000000]/65"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}

        {!text.trim() && chips.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-[#000000]/75">Tap to add</p>
            <div className="flex flex-wrap gap-2">
              {chips.map(({ item, low }) => (
                <button
                  key={item.item_name}
                  type="button"
                  disabled={saving}
                  onClick={() => add([item], false)}
                  className={chipClass}
                >
                  {low ? (
                    <Clock className="h-3.5 w-3.5 text-[#9e0059]" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 text-[#390099]" />
                  )}
                  {item.item_name}
                  {low && (
                    <span className="font-normal text-[#9e0059]">
                      may run out
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
