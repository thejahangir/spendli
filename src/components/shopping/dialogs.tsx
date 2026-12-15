"use client";

import { useState, type FormEvent } from "react";
import { Check, Send, Trash2, Users } from "lucide-react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { QuantityPicker } from "@/components/market/quantity-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectMenu } from "@/components/ui/select-menu";
import { createRecordId } from "@/lib/add-spend-helpers";
import {
  buildListTitle,
  MARKET_SUB_CATEGORIES,
  summarizeItems,
  toExpenseCategory,
} from "@/lib/market-list";
import { pushFamilyAlert } from "@/lib/native-notify";
import { groupOf, tripNote } from "@/lib/shopping";
import {
  changeShoppingItem,
  finishShopping,
  sendShoppingItems,
} from "@/lib/shopping-actions";
import {
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { findBudgetForSpend } from "@/lib/spend-categories";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import type {
  BudgetJar,
  Household,
  PaymentMethod,
  PriceBookEntry,
  Profile,
  ShoppingItem,
} from "@/types/database";

const GROUP_OPTIONS = MARKET_SUB_CATEGORIES.map((s) => ({
  value: s.name,
  label: s.name,
}));

interface EditItemDialogProps {
  item: ShoppingItem;
  prices: PriceBookEntry[];
  onDelete: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function EditItemDialog({
  item,
  prices,
  onDelete,
  onClose,
  onRefresh,
}: EditItemDialogProps) {
  const [name, setName] = useState(item.item_name);
  const [quantity, setQuantity] = useState(item.quantity_label ?? "");
  const [group, setGroup] = useState(() => groupOf(item));
  const [price, setPrice] = useState(
    item.estimated_cost ? String(Number(item.estimated_cost)) : ""
  );
  const [urgent, setUrgent] = useState(Boolean(item.is_urgent));
  const { saving, error, setError, save } = useSaving();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a name.");
      return;
    }
    const ok = await save(() =>
      changeShoppingItem(item.id, {
        item_name: name.trim(),
        quantity_label: quantity || null,
        category: group,
        is_urgent: urgent,
        estimated_cost: Number(price) || null,
      })
    );
    if (!ok) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Change {item.item_name}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="shop-name">Name</Label>
            <Input
              id="shop-name"
              autoComplete="off"
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>How much?</Label>
            <QuantityPicker
              itemName={item.item_name}
              category={group}
              value={quantity}
              priceBookEntries={prices}
              onChange={setQuantity}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Where in the shop?</Label>
            <SelectMenu
              ariaLabel="Where in the shop"
              value={group}
              options={GROUP_OPTIONS}
              onChange={setGroup}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="shop-price">Price, if you know it</Label>
            <AmountInput id="shop-price" value={price} onChange={setPrice} />
          </div>
          <Pill active={urgent} onClick={() => setUrgent((v) => !v)}>
            <span className="inline-flex items-center gap-1.5">
              {urgent && <Check className="h-3.5 w-3.5" />}
              Urgent
            </span>
          </Pill>
          <ErrorNote text={error} />
          <div className="space-y-2">
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
            <button
              type="button"
              disabled={saving}
              onClick={onDelete}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
            >
              <Trash2 className="h-4 w-4" />
              Remove from the list
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface FinishDialogProps {
  /** What is in the basket when this opens */
  items: ShoppingItem[];
  leftCount: number;
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  onClose: () => void;
  onDone: (trip: { id: string; itemIds: string[]; total: number }) => Promise<void>;
}

/** One total for everything in the basket. */
export function FinishDialog({
  items,
  leftCount,
  profile,
  household,
  jars,
  onClose,
  onDone,
}: FinishDialogProps) {
  // The same on every retry, so a lost answer never saves twice
  const [tripId] = useState(createRecordId);
  const categories = [...new Set(items.map(toBuyCategory))];
  const itemsIn = (category: string) =>
    items.filter((i) => toBuyCategory(i) === category);
  const mainCategory = [...categories].sort(
    (a, b) => itemsIn(b).length - itemsIn(a).length
  )[0];
  const budgetFor = (category: string, list: ShoppingItem[]) =>
    findBudgetForSpend(
      category,
      list.length === 1 ? list[0].item_name : "",
      jars
    );

  const [split, setSplit] = useState(false);
  const [total, setTotal] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [jarId, setJarId] = useState(() => budgetFor(mainCategory, items));
  const paymentKey = `spendli_last_payment_method_${profile.id}`;
  const [method, setMethod] = useState<PaymentMethod>(() =>
    window.localStorage.getItem(paymentKey) === "bank" ? "bank" : "cash"
  );
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again. It will never be saved twice."
  );

  const sum = split
    ? categories.reduce((t, c) => t + (Number(amounts[c]) || 0), 0)
    : Number(total) || 0;
  const inPlace = Number(
    (method === "cash"
      ? household.cash_in_hand_balance
      : household.bank_balance) || 0
  );

  async function finish(withSpend: boolean) {
    if (withSpend && sum <= 0) {
      setError("Please enter how much you paid.");
      return;
    }
    const day = getTodayIso();
    const parts = !withSpend
      ? []
      : split
        ? categories
            .filter((c) => Number(amounts[c]) > 0)
            .map((category) => ({
              amount: Number(amounts[category]),
              category,
              note: tripNote(itemsIn(category)),
              jarId: budgetFor(category, itemsIn(category)),
              itemIds: itemsIn(category).map((i) => i.id),
            }))
        : [
            {
              amount: sum,
              category: mainCategory,
              note: tripNote(items),
              jarId,
              itemIds: items.map((i) => i.id),
            },
          ];
    let saved = 0;
    const itemIds = items.map((i) => i.id);
    const ok = await save(async () => {
      saved = await finishShopping({ id: tripId, itemIds, parts, method, day });
    });
    if (!ok) return;

    if (saved > 0) {
      window.localStorage.setItem(paymentKey, method);
      pushFamilyAlert({
        householdId: household.id,
        kind: "shopping",
        title: `${profile.full_name} did the shopping`,
        body: `${summarizeItems(items, 3)} • ${formatCurrency(saved)}`,
      });
    }
    await onDone({ id: tripId, itemIds, total: saved });

    // Reminders and price tips only. The spend itself is safe.
    try {
      await syncPantryCyclesFromPurchase({
        householdId: household.id,
        itemNames: items.map((i) => ({
          name: i.item_name,
          quantity: i.quantity_label ?? undefined,
        })),
        boughtDate: day,
      });
      if (items.length === 1 && items[0].quantity_label) {
        await recordPriceBookEntry({
          householdId: household.id,
          itemName: items[0].item_name,
          unitLabel: items[0].quantity_label,
          unitPrice: saved,
          recordedDate: day,
        });
      }
    } catch {
      // Nothing the family has to know
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>How much did you pay?</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {summarizeItems(items, 4)}
            {leftCount > 0 &&
              `. ${leftCount} not bought ${leftCount === 1 ? "stays" : "stay"} on the list.`}
          </p>
        </DialogHeader>
        <form
          noValidate
          className="mt-3 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            finish(true);
          }}
        >
          {categories.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <Pill active={!split} onClick={() => setSplit(false)}>
                One total
              </Pill>
              <Pill active={split} onClick={() => setSplit(true)}>
                Split by type
              </Pill>
            </div>
          )}

          {split ? (
            categories.map((category) => {
              const jar = jars.find(
                (j) => j.id === budgetFor(category, itemsIn(category))
              );
              return (
                <div key={category} className="space-y-1.5">
                  <Label htmlFor={`paid-${category}`}>{category}</Label>
                  <AmountInput
                    id={`paid-${category}`}
                    value={amounts[category] ?? ""}
                    onChange={(value) => {
                      setAmounts((now) => ({ ...now, [category]: value }));
                      setError(null);
                    }}
                  />
                  <p className="text-xs text-[#000000]/75">
                    {summarizeItems(itemsIn(category), 3)}
                    {jar ? `. Goes into ${jar.name}.` : ". Not in any budget."}
                  </p>
                </div>
              );
            })
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="paid-total">Total</Label>
              <AmountInput
                id="paid-total"
                value={total}
                onChange={(value) => {
                  setTotal(value);
                  setError(null);
                }}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Paid from</Label>
            <div className="flex flex-wrap gap-2">
              <Pill active={method === "cash"} onClick={() => setMethod("cash")}>
                Cash in hand
              </Pill>
              <Pill active={method === "bank"} onClick={() => setMethod("bank")}>
                Bank or UPI
              </Pill>
            </div>
            <p className="text-xs text-[#000000]/75">
              {inPlace < sum ? "You have only" : "You have"}{" "}
              {formatCurrency(inPlace)} there.
            </p>
          </div>

          {!split && jars.length > 0 && (
            <div className="space-y-1.5">
              <Label>Goes into budget</Label>
              <SelectMenu
                ariaLabel="Goes into budget"
                value={jarId}
                options={[
                  ...jars.map((j) => ({ value: j.id, label: j.name })),
                  { value: "", label: "No budget" },
                ]}
                onChange={setJarId}
              />
            </div>
          )}

          <ErrorNote text={error} />
          <div className="space-y-1">
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving ? "Saving..." : sum > 0 ? `Save ${formatCurrency(sum)}` : "Save"}
            </Button>
            <button
              type="button"
              disabled={saving}
              onClick={() => finish(false)}
              className="min-h-[44px] w-full text-xs font-medium text-[#390099] disabled:opacity-50"
            >
              Finish without adding a spend
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const toBuyCategory = (item: ShoppingItem) =>
  toExpenseCategory({ item_name: item.item_name, category: groupOf(item) });

interface SendDialogProps {
  items: ShoppingItem[];
  members: Profile[];
  profile: Profile;
  householdId: string;
  onClose: () => void;
  onSent: (itemIds: string[], to: string) => Promise<void>;
}

/** Asks someone who is outside to bring some of the things. */
export function SendDialog({
  items,
  members,
  profile,
  householdId,
  onClose,
  onSent,
}: SendDialogProps) {
  const others = members.filter((m) => m.id !== profile.id);
  const [requestId] = useState(createRecordId);
  const [picked, setPicked] = useState<string[]>(() => items.map((i) => i.id));
  const [personId, setPersonId] = useState<string | null>(
    others.length === 1 ? others[0].id : null
  );
  const { saving, error, save } = useSaving();

  const chosen = items.filter((i) => picked.includes(i.id));
  const person = others.find((m) => m.id === personId);
  const firstName = person?.full_name.trim().split(/\s+/)[0] ?? "Anyone";
  const isAll = chosen.length === items.length;

  async function send() {
    const urgent = chosen.some((i) => i.is_urgent);
    const itemIds = chosen.map((i) => i.id);
    const ok = await save(() =>
      sendShoppingItems({
        requestId,
        itemIds,
        assignedTo: personId,
        title: buildListTitle(chosen, urgent, ""),
      })
    );
    if (!ok) return;
    pushFamilyAlert({
      householdId,
      kind: "market",
      onlyUserId: personId,
      title: `${urgent ? "Urgent: " : ""}${profile.full_name} asked to bring home`,
      body: summarizeItems(chosen, 3),
    });
    await onSent(itemIds, person ? firstName : "the family");
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Send to someone</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            These things move from here to Bring Home, so nobody buys them twice.
          </p>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label>Who is outside?</Label>
            <div className="flex flex-wrap gap-2">
              <Pill active={!person} onClick={() => setPersonId(null)}>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Anyone
                </span>
              </Pill>
              {others.map((m) => (
                <Pill
                  key={m.id}
                  active={m.id === personId}
                  onClick={() => setPersonId(m.id)}
                >
                  {m.full_name.trim().split(/\s+/)[0]}
                </Pill>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>What to bring</Label>
              <button
                type="button"
                onClick={() => setPicked(isAll ? [] : items.map((i) => i.id))}
                className="min-h-[44px] px-1 text-xs font-medium text-[#390099]"
              >
                {isAll ? "Choose none" : "Choose all"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {items.map((item) => {
                const isPicked = picked.includes(item.id);
                return (
                  <Pill
                    key={item.id}
                    active={isPicked}
                    onClick={() =>
                      setPicked((now) =>
                        isPicked
                          ? now.filter((id) => id !== item.id)
                          : [...now, item.id]
                      )
                    }
                  >
                    {[item.item_name, item.quantity_label].filter(Boolean).join(" ")}
                  </Pill>
                );
              })}
            </div>
          </div>
          <ErrorNote text={error} />
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={saving || chosen.length === 0}
            onClick={send}
          >
            <Send className="h-4 w-4" />
            {saving
              ? "Sending..."
              : `Send ${chosen.length} to ${person ? firstName : "everyone"}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
