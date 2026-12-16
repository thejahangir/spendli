"use client";

import { useState } from "react";
import { Banknote, Check, Delete, Landmark, Wallet } from "lucide-react";
import type {
  BudgetJar,
  Household,
  MarketRequest,
  PaymentMethod,
  Profile,
} from "@/types/database";
import { createRecordId } from "@/lib/add-spend-helpers";
import { deductPurseForExpense } from "@/lib/household-actions";
import {
  buildBringHomeNote,
  buildListTitle,
  summarizeItems,
  toExpenseCategory,
} from "@/lib/market-list";
import { pushFamilyAlert } from "@/lib/native-notify";
import {
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { findBudgetForSpend } from "@/lib/spend-categories";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectMenu } from "@/components/ui/select-menu";

interface MarketCheckoutModalProps {
  request: MarketRequest | null;
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  onClose: () => void;
  /** Gets a short message to show on the page */
  onCompleted: (message: string) => Promise<void>;
}

const KEYPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "C",
  "0",
  "DEL",
];

type LeftItemsChoice = "keep" | "skip" | "bought";

const LEFT_CHOICES: Array<[LeftItemsChoice, string]> = [
  ["keep", "Keep for later"],
  ["skip", "Not needed"],
  ["bought", "Bought too"],
];

interface SaveAttempt {
  expenseIds: string[];
  completedAt: string;
}

// The same ids are used on every retry, also after closing and opening this
// window again, so one shopping trip can never be added twice.
const attempts = new Map<string, SaveAttempt>();

export function MarketCheckoutModal(props: MarketCheckoutModalProps) {
  const { request, onClose } = props;
  return (
    <Dialog open={Boolean(request)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>How much did you spend?</DialogTitle>
        </DialogHeader>
        {request && (
          <CheckoutForm key={request.id} {...props} request={request} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CheckoutForm({
  request,
  profile,
  household,
  jars,
  onClose,
  onCompleted,
}: MarketCheckoutModalProps & { request: MarketRequest }) {
  const items = request.market_request_items ?? [];
  const ticked = items.filter((i) => i.is_bought);
  const left = items.filter((i) => !i.is_bought);

  const [leftChoice, setLeftChoice] = useState<LeftItemsChoice>(
    ticked.length === 0 ? "bought" : "keep"
  );
  const bought = leftChoice === "bought" ? items : ticked;
  const categories = [...new Set(bought.map(toExpenseCategory))];

  const [splitWanted, setSplitWanted] = useState(false);
  const split = splitWanted && categories.length > 1;
  const [total, setTotal] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [pickedCategory, setPickedCategory] = useState("");
  const activeCategory = categories.includes(pickedCategory)
    ? pickedCategory
    : (categories[0] ?? "Groceries");
  // Budgets the person changed by hand, by category ("" = the whole bill)
  const [pickedJars, setPickedJars] = useState<Record<string, string>>({});

  const paymentKey = `spendli_last_payment_method_${profile.id}`;
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    window.localStorage.getItem(paymentKey) === "bank" ? "bank" : "cash"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemsIn = (category: string) =>
    bought.filter((i) => toExpenseCategory(i) === category);
  // One bill goes under the category that has the most items
  const mainCategory =
    [...categories].sort((a, b) => itemsIn(b).length - itemsIn(a).length)[0] ??
    "Groceries";

  /** Pass null for the whole bill. */
  function jarFor(category: string | null): string {
    const picked = pickedJars[category ?? ""];
    if (picked !== undefined) return picked;
    const list = category ? itemsIn(category) : bought;
    return findBudgetForSpend(
      category ?? mainCategory,
      list.length === 1 ? list[0].item_name : "",
      jars
    );
  }

  const computedTotal = split
    ? categories.reduce((sum, c) => sum + Number(amounts[c] || 0), 0)
    : Number(total || 0);

  function pressKey(key: string) {
    const update = (current: string) => {
      if (key === "C") return "";
      if (key === "DEL") return current.slice(0, -1);
      if (current === "0" || current === "") return key;
      return current.length >= 7 ? current : `${current}${key}`;
    };
    if (split) {
      setAmounts((prev) => ({
        ...prev,
        [activeCategory]: update(prev[activeCategory] || ""),
      }));
    } else {
      setTotal(update);
    }
  }

  async function keepLeftItems() {
    const supabase = createClient();
    const nextListId = createRecordId();
    const { error: listError } = await supabase.from("market_requests").insert({
      id: nextListId,
      household_id: household.id,
      created_by: profile.id,
      assigned_to: null,
      title: buildListTitle(left, false, "Left from last time"),
      status: "open",
      payment_method: "bank",
    });
    if (listError) throw listError;
    const { error: moveError } = await supabase
      .from("market_request_items")
      .update({ request_id: nextListId })
      .in(
        "id",
        left.map((i) => i.id)
      );
    if (moveError) {
      await supabase.from("market_requests").delete().eq("id", nextListId);
      throw moveError;
    }
  }

  async function save() {
    if (saving) return;
    setError(null);
    if (bought.length === 0) {
      setError("Tick what you bought, or choose “Bought too”.");
      return;
    }
    if (computedTotal <= 0) {
      setError("Please enter how much you spent.");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const todayIso = getTodayIso();
    const attempt: SaveAttempt = attempts.get(request.id) ?? {
      expenseIds: [],
      completedAt: new Date().toISOString(),
    };
    attempts.set(request.id, attempt);

    const parts = split
      ? categories
          .map((category) => ({
            category,
            jarId: jarFor(category),
            amount: Number(amounts[category] || 0),
            items: itemsIn(category),
          }))
          .filter((p) => p.amount > 0)
      : [
          {
            category: mainCategory,
            jarId: jarFor(null),
            amount: computedTotal,
            items: bought,
          },
        ];
    while (attempt.expenseIds.length < parts.length) {
      attempt.expenseIds.push(createRecordId());
    }

    // Step 1: save the spend and close the list. Only this can be "not saved".
    let someoneElseFinished = false;
    try {
      const extraIds = attempt.expenseIds.slice(parts.length);
      if (extraIds.length > 0) {
        // Left over from an earlier try that was split into more parts
        const { error: extraError } = await supabase
          .from("expenses")
          .delete()
          .in("id", extraIds);
        if (extraError) throw extraError;
      }

      const { error: spendError } = await supabase.from("expenses").upsert(
        parts.map((part, index) => ({
          id: attempt.expenseIds[index],
          household_id: household.id,
          jar_id: part.jarId || null,
          user_id: profile.id,
          amount: part.amount,
          category: part.category,
          note: buildBringHomeNote(part.items),
          expense_date: todayIso,
          is_recurring: false,
          is_private: false,
          payment_method: paymentMethod,
        })),
        { onConflict: "id" }
      );
      if (spendError) throw spendError;

      const { data: closed, error: closeError } = await supabase
        .from("market_requests")
        .update({
          status: "completed",
          total_spent: computedTotal,
          payment_method: paymentMethod,
          completed_at: attempt.completedAt,
          assigned_to: profile.id,
        })
        .eq("id", request.id)
        .neq("status", "completed")
        .select("id");
      if (closeError) throw closeError;

      if (!closed?.length) {
        // Already closed: by an earlier try of ours, or by someone else?
        const { data: current, error: checkError } = await supabase
          .from("market_requests")
          .select("completed_at")
          .eq("id", request.id)
          .maybeSingle();
        if (checkError) throw checkError;
        someoneElseFinished =
          !current?.completed_at ||
          new Date(current.completed_at).getTime() !==
            new Date(attempt.completedAt).getTime();
        if (someoneElseFinished) {
          const { error: removeError } = await supabase
            .from("expenses")
            .delete()
            .in("id", attempt.expenseIds);
          if (removeError) throw removeError;
        }
      }
    } catch {
      setError(
        "Could not save. Check your internet and tap Done again. It will not be added twice."
      );
      setSaving(false);
      return;
    }

    attempts.delete(request.id);
    if (someoneElseFinished) {
      onClose();
      await onCompleted(
        "This list was already finished or removed, so your amount was not added."
      );
      return;
    }

    // Step 2: the spend is saved. Problems below are shown as notes.
    const warnings: string[] = [];
    window.localStorage.setItem(paymentKey, paymentMethod);

    const balanceUpdated = await deductPurseForExpense(
      household,
      computedTotal,
      paymentMethod
    ).catch(() => false);
    if (!balanceUpdated) {
      warnings.push("Please check your cash and bank balance.");
    }

    if (left.length > 0 && leftChoice === "bought") {
      try {
        const { error: tickError } = await supabase
          .from("market_request_items")
          .update({ is_bought: true })
          .in(
            "id",
            left.map((i) => i.id)
          );
        if (tickError) throw tickError;
      } catch {
        warnings.push("Some items may still show as not bought.");
      }
    }
    if (left.length > 0 && leftChoice === "keep") {
      try {
        await keepLeftItems();
      } catch {
        warnings.push(
          `Please add again for next time: ${summarizeItems(left, 5)}.`
        );
      }
    }

    if (request.created_by !== profile.id) {
      pushFamilyAlert({
        householdId: household.id,
        kind: "market",
        onlyUserId: request.created_by,
        title: `${profile.full_name} bought your list`,
        body: `${summarizeItems(bought, 3)} • ${formatCurrency(computedTotal)}`,
      });
    }

    try {
      await syncPantryCyclesFromPurchase({
        householdId: household.id,
        itemNames: bought.map((it) => ({
          name: it.item_name,
          quantity: it.quantity_label,
        })),
        boughtDate: todayIso,
      });
      if (bought.length === 1) {
        await recordPriceBookEntry({
          householdId: household.id,
          itemName: bought[0].item_name,
          unitLabel: bought[0].quantity_label,
          unitPrice: computedTotal,
          recordedDate: todayIso,
        });
      }
    } catch {
      // Reminders and price tips only. The spend itself is safe.
    }

    onClose();
    await onCompleted(
      [`${formatCurrency(computedTotal)} saved.`, ...warnings].join(" ")
    );
  }

  const choiceClass = (active: boolean) =>
    `min-h-[44px] rounded-xl border px-2 text-sm font-medium transition-colors ${
      active
        ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
        : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
    }`;
  const budgetCategory = split ? activeCategory : null;
  const wallets = [
    {
      value: "cash" as const,
      label: "Cash",
      Icon: Banknote,
      balance: household.cash_in_hand_balance,
    },
    {
      value: "bank" as const,
      label: "Bank / UPI",
      Icon: Landmark,
      balance: household.bank_balance,
    },
  ];

  return (
    <div className="mt-3 space-y-4">
      {left.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-[#390099]/30 bg-[#390099]/5 p-3">
          <p className="text-sm font-medium text-[#000000]">
            {ticked.length === 0 ? "Nothing is ticked" : "Not ticked"}:{" "}
            {summarizeItems(left, 4)}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {LEFT_CHOICES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={leftChoice === value}
                onClick={() => setLeftChoice(value)}
                className={choiceClass(leftChoice === value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {categories.length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={!split}
            onClick={() => setSplitWanted(false)}
            className={choiceClass(!split)}
          >
            One total bill
          </button>
          <button
            type="button"
            aria-pressed={split}
            onClick={() => setSplitWanted(true)}
            className={choiceClass(split)}
          >
            Split the bill
          </button>
        </div>
      )}

      {split ? (
        <div data-amounts="show" className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={activeCategory === category}
                onClick={() => setPickedCategory(category)}
                className={`flex min-h-[56px] flex-col justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                  activeCategory === category
                    ? "border-[#390099] bg-[#390099]/10"
                    : "border-[#DFE3E8] bg-[#F8F9FA]"
                }`}
              >
                <span className="text-xs text-[#000000]">{category}</span>
                <span className="text-lg font-medium text-[#000000]">
                  ₹{amounts[category] || "0"}
                </span>
              </button>
            ))}
          </div>
          <p className="text-right text-sm font-medium text-[#9e0059]">
            Total: {formatCurrency(computedTotal)}
          </p>
        </div>
      ) : (
        <p data-amounts="show" className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] px-4 py-3 text-center text-4xl font-medium tracking-tight text-[#000000]">
          ₹{total || "0"}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2">
        {KEYPAD_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={
              key === "DEL" ? "Delete last number" : key === "C" ? "Clear" : key
            }
            onClick={() => pressKey(key)}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] text-xl font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA] active:scale-[0.98]"
          >
            {key === "DEL" ? (
              <Delete className="h-5 w-5" />
            ) : key === "C" ? (
              <span className="text-sm">Clear</span>
            ) : (
              key
            )}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-[#000000]">Paid using</p>
        <div className="grid grid-cols-2 gap-2">
          {wallets.map(({ value, label, Icon, balance }) => (
            <button
              key={value}
              type="button"
              aria-pressed={paymentMethod === value}
              onClick={() => setPaymentMethod(value)}
              className={`${choiceClass(paymentMethod === value)} !px-3 py-2 text-left`}
            >
              <span className="flex items-center gap-2">
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </span>
              <span className="text-xs font-normal">
                {formatCurrency(Number(balance || 0))}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-[#000000]">
          {split ? `${activeCategory} goes into budget` : "Goes into budget"}
        </p>
        <SelectMenu
          ariaLabel="Goes into budget"
          icon={<Wallet className="h-4 w-4 shrink-0 text-[#390099]" />}
          value={jarFor(budgetCategory)}
          options={[
            ...jars.map((j) => ({ value: j.id, label: j.name })),
            { value: "", label: "No budget" },
          ]}
          onChange={(jarId) =>
            setPickedJars((prev) => ({
              ...prev,
              [budgetCategory ?? ""]: jarId,
            }))
          }
        />
      </div>

      {/* Stays in view while the rest scrolls on small phones */}
      <div className="sticky bottom-0 z-10 space-y-2">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-[#ff0054]/40 bg-[#FFFFFF] p-3 text-sm font-medium text-[#ff0054]"
          >
            {error}
          </p>
        )}

        <Button
          type="button"
          data-amounts="show"
          size="lg"
          className="w-full"
          disabled={saving}
          onClick={save}
        >
          <Check className="h-5 w-5" />
          {saving
            ? "Saving..."
            : computedTotal > 0
              ? `Done • Save ${formatCurrency(computedTotal)}`
              : "Done"}
        </Button>
      </div>
    </div>
  );
}
