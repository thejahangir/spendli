"use client";

import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  Check,
  Landmark,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import type {
  BudgetJar,
  Household,
  PaymentMethod,
  Profile,
  ShoppingItem,
} from "@/types/database";
import {
  deductPurseForExpense,
  findKitchenGroceriesJarId,
} from "@/lib/household-actions";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";

interface ShoppingTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  items: ShoppingItem[];
  onRefresh: () => Promise<void>;
}

export function ShoppingTab({
  profile,
  household,
  members,
  jars,
  items,
  onRefresh,
}: ShoppingTabProps) {
  const [itemName, setItemName] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [adding, setAdding] = useState(false);

  const [optimisticItems, setOptimisticItems] = useState<ShoppingItem[]>(items);
  useEffect(() => {
    setOptimisticItems(items);
  }, [items]);

  const [checkingItem, setCheckingItem] = useState<ShoppingItem | null>(null);
  const [costInput, setCostInput] = useState("");
  const [purse, setPurse] = useState<PaymentMethod>("cash");
  const [savingCheck, setSavingCheck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const deleteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  useEffect(() => {
    const timers = deleteTimersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
    };
  }, []);

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const unchecked = optimisticItems.filter((i) => !i.is_checked);
  const checked = optimisticItems.filter((i) => i.is_checked);
  const kitchenJarId = findKitchenGroceriesJarId(jars);
  const kitchenJarName =
    jars.find((j) => j.id === kitchenJarId)?.name || "Kitchen & Groceries";

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!itemName.trim()) return;

    const est = estimatedCost.trim() ? Number(estimatedCost) : null;
    setAdding(true);
    try {
      const supabase = createClient();
      const { error: insertErr } = await supabase.from("shopping_list").insert({
        household_id: household.id,
        item_name: itemName.trim(),
        estimated_cost: est && Number.isFinite(est) && est > 0 ? est : null,
        added_by: profile.id,
        is_checked: false,
      });

      if (insertErr) {
        setError(insertErr.message);
        return;
      }

      setItemName("");
      setEstimatedCost("");
      pushFamilyAlert({
        householdId: household.id,
        title: `${profile.full_name} added "${itemName.trim()}"`,
        body: "Family Shopping List",
      });
      await onRefresh();
    } finally {
      setAdding(false);
    }
  }

  function openCheckOffModal(item: ShoppingItem) {
    setCheckingItem(item);
    setCostInput(
      item.estimated_cost ? String(Math.round(Number(item.estimated_cost))) : ""
    );
    setPurse("cash");
  }

  async function handleConfirmCheckAndLog(e: React.FormEvent) {
    e.preventDefault();
    if (!checkingItem) return;

    const amt = Number(costInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Please enter how much this item cost.");
      return;
    }

    setSavingCheck(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: expErr } = await supabase.from("expenses").insert({
        household_id: household.id,
        jar_id: kitchenJarId,
        user_id: profile.id,
        amount: amt,
        category: "Groceries",
        note: checkingItem.item_name,
        expense_date: getTodayIso(),
        is_recurring: false,
        is_private: false,
        payment_method: purse,
      });

      if (expErr) {
        setError(expErr.message);
        return;
      }

      await deductPurseForExpense(household, amt, purse);
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(
          profile.full_name,
          amt,
          "Groceries",
          checkingItem.item_name
        ),
      });

      await supabase
        .from("shopping_list")
        .update({
          is_checked: true,
          checked_at: new Date().toISOString(),
        })
        .eq("id", checkingItem.id);

      setCheckingItem(null);
      await onRefresh();
    } finally {
      setSavingCheck(false);
    }
  }

  async function handleCheckWithoutCost() {
    if (!checkingItem) return;
    setSavingCheck(true);
    try {
      const supabase = createClient();
      await supabase
        .from("shopping_list")
        .update({
          is_checked: true,
          checked_at: new Date().toISOString(),
        })
        .eq("id", checkingItem.id);
      setCheckingItem(null);
      await onRefresh();
    } finally {
      setSavingCheck(false);
    }
  }

  async function handleUncheck(id: string) {
    const prev = optimisticItems;
    setOptimisticItems((cur) =>
      cur.map((i) =>
        i.id === id ? { ...i, is_checked: false, checked_at: null } : i
      )
    );
    try {
      const supabase = createClient();
      const { error: updErr } = await supabase
        .from("shopping_list")
        .update({ is_checked: false, checked_at: null })
        .eq("id", id);
      if (updErr) throw updErr;
      await onRefresh();
    } catch {
      setOptimisticItems(prev);
      setUndoToast({
        id: `uncheck-err-${id}`,
        message: "Could not restore item — rolled back.",
        tone: "error",
      });
    }
  }

  function handleDeleteItem(id: string) {
    const target = optimisticItems.find((i) => i.id === id);
    if (!target) return;
    setOptimisticItems((cur) => cur.filter((i) => i.id !== id));

    const timer = setTimeout(async () => {
      deleteTimersRef.current.delete(id);
      try {
        const supabase = createClient();
        const { error: delErr } = await supabase
          .from("shopping_list")
          .delete()
          .eq("id", id);
        if (delErr) throw delErr;
        await onRefresh();
      } catch {
        setOptimisticItems((cur) => [target, ...cur]);
        setUndoToast({
          id: `del-err-${id}`,
          message: "Could not delete item — restored.",
          tone: "error",
        });
      }
    }, 5000);

    deleteTimersRef.current.set(id, timer);

    setUndoToast({
      id: `del-shop-${id}-${Date.now()}`,
      message: `Removed "${target.item_name}"`,
      tone: "default",
      onUndo: () => {
        const t = deleteTimersRef.current.get(id);
        if (t) {
          clearTimeout(t);
          deleteTimersRef.current.delete(id);
        }
        setOptimisticItems((cur) => [target, ...cur]);
      },
    });
  }

  async function handleClearChecked() {
    const supabase = createClient();
    await supabase
      .from("shopping_list")
      .delete()
      .eq("household_id", household.id)
      .eq("is_checked", true);
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Shopping List</h2>
        <p className="text-sm font-normal text-[#000000]">
          Tick items bought to add them straight to {kitchenJarName}
        </p>
      </div>

      {/* Add to Shared Shopping List Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-[#390099]" />
            Family Shopping List
          </CardTitle>
          <p className="text-sm font-normal text-[#000000]">
            Add items anyone at home can pick up — checking an item logs it
            straight to {kitchenJarName}.
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAddItem}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-6">
              <Input
                id="shopping-item-input"
                placeholder="What do we need? (e.g. Milk, Oil, Tomatoes)"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="Est. ₹ (Optional)"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Button
                type="submit"
                size="default"
                className="w-full"
                disabled={adding}
              >
                <Plus className="h-4 w-4" />
                {adding ? "Adding..." : "Add Item"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
          {error}
        </div>
      )}

      {/* To Buy Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-medium text-[#000000]">
            To Buy ({unchecked.length})
          </h3>
        </div>

        {unchecked.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your family shopping list is empty"
            description="Add milk, vegetables, or groceries above so everyone stays in sync."
            actionLabel="Add first item"
            onAction={() => {
              document.getElementById("shopping-item-input")?.focus();
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {unchecked.map((item) => {
              const adder = memberMap.get(item.added_by);
              const adderIndex = members.findIndex(
                (m) => m.id === item.added_by
              );

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-4 shadow-[0_0_2px_0_rgba(145,158,171,0.18),0_10px_20px_-4px_rgba(145,158,171,0.10)]"
                >
                  <button
                    type="button"
                    onClick={() => openCheckOffModal(item)}
                    className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#390099] bg-[#FFFFFF] text-[#390099] transition-all duration-200 hover:scale-105">
                      <Check className="h-4 w-4 opacity-30" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium text-[#000000]">
                        {item.item_name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-normal text-[#000000]">
                        <MemberAvatar
                          member={adder}
                          colorIndex={
                            adderIndex >= 0 ? adderIndex : undefined
                          }
                          size="xs"
                          showName
                          isCurrentUser={item.added_by === profile.id}
                        />
                        {item.estimated_cost && (
                          <span className="tabular-nums text-[#000000]/75">
                            • Est. {formatCurrency(Number(item.estimated_cost))}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Delete ${item.item_name}`}
                    onClick={() => handleDeleteItem(item.id)}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] text-[#ff0054] hover:bg-[#ff0054]/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Checked Off Section */}
      {checked.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-medium text-[#000000]">
              Bought ({checked.length})
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearChecked}
            >
              Clear Bought
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {checked.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] px-4 py-3 shadow-[0_0_2px_0_rgba(145,158,171,0.18),0_10px_20px_-4px_rgba(145,158,171,0.10)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#9e0059] text-[#FFFFFF]">
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="truncate text-sm font-medium text-[#000000] line-through">
                    {item.item_name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleUncheck(item.id)}
                  className="inline-flex min-h-[48px] items-center gap-1 rounded-xl px-3 text-xs font-medium text-[#390099] hover:bg-[#F8F9FA]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Buy Again
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Check-Off Cost Popup */}
      <Dialog
        open={Boolean(checkingItem)}
        onOpenChange={(open) => !open && setCheckingItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>How much did it cost?</DialogTitle>
          </DialogHeader>
          {checkingItem && (
            <form onSubmit={handleConfirmCheckAndLog} className="mt-3 space-y-4">
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3">
                <p className="text-xs font-medium text-[#000000]">Item</p>
                <p className="text-lg font-medium text-[#000000]">
                  {checkingItem.item_name}
                </p>
                <p className="mt-0.5 text-xs font-normal text-[#9e0059]">
                  Will log automatically into {kitchenJarName}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="shopCost">Amount Paid (₹)</Label>
                <Input
                  id="shopCost"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  placeholder="e.g. 120"
                  value={costInput}
                  onChange={(e) => setCostInput(e.target.value)}
                  className="text-2xl font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPurse("cash")}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${
                    purse === "cash"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  Cash in Hand
                </button>
                <button
                  type="button"
                  onClick={() => setPurse("bank")}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${
                    purse === "bank"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Landmark className="h-4 w-4" />
                  Bank & Online
                </button>
              </div>

              <div className="space-y-2 pt-1">
                <Button
                  type="submit"
                  variant="green"
                  size="lg"
                  className="w-full"
                  disabled={savingCheck}
                >
                  {savingCheck
                    ? "Logging..."
                    : `Save & Log to ${kitchenJarName}`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  className="w-full"
                  disabled={savingCheck}
                  onClick={handleCheckWithoutCost}
                >
                  Just Check Off (No Cost)
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <UndoToast toast={undoToast} onDismiss={() => setUndoToast(null)} />
    </div>
  );
}
