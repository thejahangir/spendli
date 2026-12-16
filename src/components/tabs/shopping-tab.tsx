"use client";

import { useCallback, useMemo, useState } from "react";
import { Play, Send } from "lucide-react";
import { AddBox } from "@/components/shopping/add-box";
import { BoughtSection } from "@/components/shopping/bought-section";
import {
  EditItemDialog,
  FinishDialog,
  SendDialog,
} from "@/components/shopping/dialogs";
import {
  ItemRow,
  ShoppingView,
  WaitingNote,
} from "@/components/shopping/item-list";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/page-title";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";
import { createRecordId } from "@/lib/add-spend-helpers";
import { errorText } from "@/lib/budget-actions";
import {
  buildItemHistory,
  sameItem,
  type NewItem,
} from "@/lib/market-list";
import {
  getTrips,
  groupItems,
  groupOf,
  roughPrice,
  roughTotal,
  stateOf,
} from "@/lib/shopping";
import { addShoppingItems, undoShopping } from "@/lib/shopping-actions";
import { formatCurrency } from "@/lib/utils";
import type {
  BudgetJar,
  Expense,
  Household,
  MarketRequest,
  PantryCycle,
  PriceBookEntry,
  Profile,
  ShoppingItem,
} from "@/types/database";

interface ShoppingTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  /** Newest first, with ticks that are not saved yet */
  items: ShoppingItem[];
  expenses: Expense[];
  marketRequests: MarketRequest[];
  pantryCycles: PantryCycle[];
  priceBookEntries: PriceBookEntry[];
  /** Ticks that still have to be saved */
  waiting: number;
  onToggle: (item: ShoppingItem) => void;
  onForgetTicks: (ids: string[]) => void;
  onAdded: (items: NewItem[], urgent: boolean) => void;
  onDeleteItem: (item: ShoppingItem) => void;
  onClearBought: (items: ShoppingItem[]) => void;
  onRefresh: () => Promise<void>;
}

export function ShoppingTab({
  profile,
  household,
  members,
  jars,
  items,
  expenses,
  marketRequests,
  pantryCycles,
  priceBookEntries,
  waiting,
  onToggle,
  onForgetTicks,
  onAdded,
  onDeleteItem,
  onClearBought,
  onRefresh,
}: ShoppingTabProps) {
  const [editId, setEditId] = useState<string | null>(null);
  const [inShop, setInShop] = useState(false);
  const [sending, setSending] = useState(false);
  const [paying, setPaying] = useState<ShoppingItem[] | null>(null);
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const toBuy = items.filter((i) => stateOf(i) === "to-buy");
  const basket = items.filter((i) => stateOf(i) === "basket");
  const done = items.filter((i) => stateOf(i) === "done");
  const trips = getTrips(items, expenses);
  const { total, unknown } = roughTotal(toBuy, priceBookEntries);
  const editing = items.find((i) => i.id === editId);
  // Rows saved before migration 012 do not have this column
  const isReady = items.length === 0 || items[0].settled_at !== undefined;

  const history = useMemo(
    () =>
      buildItemHistory([
        {
          market_request_items: items
            .filter((i) => i.is_checked)
            .map((i) => ({
              id: i.id,
              request_id: "",
              item_name: i.item_name,
              quantity_label: i.quantity_label ?? "",
              category: groupOf(i),
              is_bought: true,
            })),
        },
        ...marketRequests,
      ]),
    [items, marketRequests]
  );

  const addedBy = (item: ShoppingItem) =>
    item.added_by === profile.id || members.length < 2
      ? undefined
      : `Added by ${
          members
            .find((m) => m.id === item.added_by)
            ?.full_name.trim()
            .split(/\s+/)[0] ?? "family"
        }`;

  async function buyAgain(item: ShoppingItem) {
    if (toBuy.some((i) => sameItem(i.item_name, item.item_name))) {
      setToast({
        id: `again-${Date.now()}`,
        message: `${item.item_name} is already on the list`,
      });
      return;
    }
    const again: NewItem = {
      item_name: item.item_name,
      quantity_label: item.quantity_label ?? "",
      category: groupOf(item),
    };
    try {
      await addShoppingItems(
        household.id,
        profile.id,
        [{ ...again, id: createRecordId() }],
        false
      );
    } catch (error) {
      setToast({
        id: `again-err-${Date.now()}`,
        message: errorText(error),
        tone: "error",
      });
      return;
    }
    onAdded([again], false);
    setToast({
      id: `again-${Date.now()}`,
      message: `${item.item_name} is on the list again`,
    });
    await onRefresh();
  }

  async function undoTrip(id: string) {
    try {
      await undoShopping(id);
    } catch {
      setToast({
        id: `undo-err-${Date.now()}`,
        message: "Could not undo. Open Bought below to try again.",
        tone: "error",
      });
      return;
    }
    await onRefresh();
  }

  return (
    <div
      className={`space-y-5 ${
        // Room for the floating button on phones
        basket.length > 0 ? "pb-16 md:pb-0" : ""
      }`}
    >
      <PageTitle
        title="Shopping List"
        detail="One list for the home that everyone can add to"
      />

      {isReady ? (
        <AddBox
          householdId={household.id}
          profile={profile}
          items={items}
          history={history}
          pantryCycles={pantryCycles}
          onAdded={onAdded}
          onRefresh={onRefresh}
        />
      ) : (
        <p
          role="status"
          className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
        >
          This page is being updated. You can see your list, but adding and
          ticking will work a little later.
        </p>
      )}

      <WaitingNote count={waiting} />

      <section aria-label="To buy" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-medium text-[#000000]">
              To buy{toBuy.length > 0 ? ` (${toBuy.length})` : ""}
            </h3>
            {total > 0 && (
              <p className="text-sm text-[#000000]/75">
                About {formatCurrency(total)}
                {unknown > 0 ? `, and ${unknown} without a price` : ""}
              </p>
            )}
          </div>
          {isReady && toBuy.length > 0 && (
            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                type="button"
                className="flex-1 px-3"
                onClick={() => setInShop(true)}
              >
                <Play className="h-4 w-4" />
                Start Shopping
              </Button>
              <Button
                type="button"
                variant="outline"
                className="flex-1 px-3"
                onClick={() => setSending(true)}
              >
                <Send className="h-4 w-4" />
                Send
              </Button>
            </div>
          )}
        </div>

        {toBuy.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#D1D5DB] px-4 py-6 text-center text-sm text-[#000000]">
            {basket.length > 0
              ? "Everything is in the basket."
              : "Nothing to buy. Add what the home needs, and the whole family sees it."}
          </p>
        ) : (
          <div className="gap-3 md:columns-2 xl:columns-3">
            {groupItems(toBuy).map((group) => (
              <section
                key={group.name}
                aria-label={group.name}
                className="mb-3 break-inside-avoid overflow-hidden rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple"
              >
                <h3
                  className={`px-3.5 pb-1 pt-2.5 text-xs font-medium ${
                    group.name === "Urgent" ? "text-[#ff0054]" : "text-[#390099]"
                  }`}
                >
                  {group.name}
                </h3>
                <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
                  {group.items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      price={roughPrice(item, priceBookEntries)}
                      by={addedBy(item)}
                      onToggle={() => isReady && onToggle(item)}
                      onOpen={() => isReady && setEditId(item.id)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      {isReady && basket.length > 0 && (
        <section aria-label="In the basket" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#000000]">
              In the basket ({basket.length})
            </h2>
            {/* On phones this stays above the bottom menu */}
            <div className="fixed inset-x-4 bottom-[108px] z-30 md:static">
              <Button
                type="button"
                className="w-full shadow-[0_10px_24px_-6px_rgba(57,0,153,0.5)] md:w-auto md:shadow-none"
                onClick={() => setPaying(basket)}
              >
                Finish Shopping ({basket.length})
              </Button>
            </div>
          </div>
          <ul className="divide-y divide-[#E6EAF0] overflow-hidden rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple dark:divide-white/10">
            {basket.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onToggle={() => onToggle(item)}
                onOpen={() => setEditId(item.id)}
              />
            ))}
          </ul>
        </section>
      )}

      {isReady && (
        <BoughtSection
          trips={trips}
          members={members}
          meId={profile.id}
          onBuyAgain={buyAgain}
          onClear={() => onClearBought(done)}
          onRefresh={onRefresh}
        />
      )}

      {inShop && (
        <ShoppingView
          items={[...toBuy, ...basket]}
          prices={priceBookEntries}
          waiting={waiting}
          onToggle={onToggle}
          onFinish={() => setPaying(basket)}
          onClose={() => setInShop(false)}
        />
      )}
      {editing && (
        <EditItemDialog
          key={editing.id}
          item={editing}
          prices={priceBookEntries}
          onDelete={() => {
            setEditId(null);
            onDeleteItem(editing);
          }}
          onClose={() => setEditId(null)}
          onRefresh={onRefresh}
        />
      )}
      {sending && (
        <SendDialog
          items={toBuy}
          members={members}
          profile={profile}
          householdId={household.id}
          onClose={() => setSending(false)}
          onSent={async (ids, to) => {
            onForgetTicks(ids);
            setSending(false);
            setToast({
              id: `sent-${Date.now()}`,
              message: `Sent to ${to}. See Bring Home.`,
              tone: "success",
            });
            await onRefresh();
          }}
        />
      )}
      {paying && (
        <FinishDialog
          items={paying}
          leftCount={toBuy.length}
          profile={profile}
          household={household}
          jars={jars}
          onClose={() => setPaying(null)}
          onDone={async ({ id, itemIds, total: paid }) => {
            onForgetTicks(itemIds);
            setPaying(null);
            setInShop(false);
            setToast({
              id: `trip-${id}`,
              message: paid > 0 ? `${formatCurrency(paid)} saved` : "Shopping finished",
              tone: "success",
              onUndo: () => undoTrip(id),
            });
            await onRefresh();
          }}
        />
      )}
      <UndoToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
