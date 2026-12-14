"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, Check, Delete, Landmark } from "lucide-react";
import type {
  BudgetJar,
  Household,
  MarketRequest,
  PaymentMethod,
  Profile,
} from "@/types/database";
import {
  deductPurseForExpense,
  findMarketCategoryJarId,
} from "@/lib/household-actions";
import {
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MarketCheckoutModalProps {
  request: MarketRequest | null;
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

const KEYPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "DEL"];

export function MarketCheckoutModal({
  request,
  profile,
  household,
  jars,
  onClose,
  onCompleted,
}: MarketCheckoutModalProps) {
  const items = useMemo(
    () => request?.market_request_items || [],
    [request]
  );

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      set.add(item.category || "Groceries");
    }
    return set.size > 0 ? Array.from(set) : ["Groceries"];
  }, [items]);

  const hasMultipleCategories = uniqueCategories.length > 1;

  const [splitMode, setSplitMode] = useState<"single" | "split">("single");
  const [singleTotal, setSingleTotal] = useState("");
  const [categoryTotals, setCategoryTotals] = useState<Record<string, string>>(
    {}
  );
  const [activeCategory, setActiveCategory] = useState<string>("Groceries");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!request) return;
    setSplitMode("single");
    setSingleTotal("");
    const initMap: Record<string, string> = {};
    for (const c of uniqueCategories) {
      initMap[c] = "";
    }
    setCategoryTotals(initMap);
    setActiveCategory(uniqueCategories[0] || "Groceries");
    setPaymentMethod("cash");
    setError(null);
  }, [request, uniqueCategories]);

  function handleKeypadPress(key: string) {
    const updateString = (current: string) => {
      if (key === "C") return "";
      if (key === "DEL") return current.slice(0, -1);
      if (current === "0") return key;
      if (current.length >= 7) return current;
      return `${current}${key}`;
    };

    if (splitMode === "single" || !hasMultipleCategories) {
      setSingleTotal((prev) => updateString(prev));
    } else {
      setCategoryTotals((prev) => ({
        ...prev,
        [activeCategory]: updateString(prev[activeCategory] || ""),
      }));
    }
  }

  const computedTotal =
    splitMode === "single" || !hasMultipleCategories
      ? Number(singleTotal || 0)
      : uniqueCategories.reduce(
          (sum, cat) => sum + Number(categoryTotals[cat] || 0),
          0
        );

  async function handleConfirm() {
    if (!request) return;
    setError(null);

    if (!Number.isFinite(computedTotal) || computedTotal <= 0) {
      setError("Please enter how much you spent using the keypad.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const todayIso = getTodayIso();

      const expenseRows: Array<{
        household_id: string;
        jar_id: string | null;
        user_id: string;
        amount: number;
        category: string;
        note: string;
        expense_date: string;
        is_recurring: boolean;
        is_private: boolean;
        payment_method: PaymentMethod;
      }> = [];

      if (splitMode === "split" && hasMultipleCategories) {
        for (const cat of uniqueCategories) {
          const amt = Number(categoryTotals[cat] || 0);
          if (amt <= 0) continue;
          const catItems = items
            .filter((i) => i.category === cat)
            .map((i) => i.item_name)
            .slice(0, 3)
            .join(", ");
          expenseRows.push({
            household_id: household.id,
            jar_id: findMarketCategoryJarId(jars, cat),
            user_id: profile.id,
            amount: amt,
            category: cat,
            note: catItems ? `${request.title}: ${catItems}` : request.title,
            expense_date: todayIso,
            is_recurring: false,
            is_private: false,
            payment_method: paymentMethod,
          });
        }
      } else {
        const primaryCat = uniqueCategories[0] || "Groceries";
        const itemSummary = items
          .map((i) => i.item_name)
          .slice(0, 3)
          .join(", ");
        expenseRows.push({
          household_id: household.id,
          jar_id: findMarketCategoryJarId(jars, primaryCat),
          user_id: profile.id,
          amount: computedTotal,
          category: primaryCat,
          note: itemSummary ? `${request.title}: ${itemSummary}` : request.title,
          expense_date: todayIso,
          is_recurring: false,
          is_private: false,
          payment_method: paymentMethod,
        });
      }

      if (expenseRows.length > 0) {
        const { error: expErr } = await supabase
          .from("expenses")
          .insert(expenseRows);

        if (expErr) {
          setError(expErr.message);
          return;
        }

        await deductPurseForExpense(household, computedTotal, paymentMethod);
      }

      // Mark remaining items bought and complete the request
      await supabase
        .from("market_request_items")
        .update({ is_bought: true })
        .eq("request_id", request.id);

      const { error: reqErr } = await supabase
        .from("market_requests")
        .update({
          status: "completed",
          total_spent: computedTotal,
          payment_method: paymentMethod,
          completed_at: new Date().toISOString(),
          assigned_to: profile.id,
        })
        .eq("id", request.id);

      if (reqErr) {
        setError(reqErr.message);
        return;
      }

      if (request.created_by !== profile.id) {
        pushFamilyAlert({
          householdId: household.id,
          onlyUserId: request.created_by,
          title: `${profile.full_name} bought your list`,
          body: `${request.title} • ${formatCurrency(computedTotal)} added to expenses`,
        });
      }

      // Sync staple refill cycles & single-item price memory automatically
      if (items.length > 0) {
        await syncPantryCyclesFromPurchase({
          householdId: household.id,
          itemNames: items.map((it) => ({
            name: it.item_name,
            quantity: it.quantity_label,
          })),
          boughtDate: todayIso,
        });

        if (items.length === 1) {
          await recordPriceBookEntry({
            householdId: household.id,
            itemName: items[0].item_name,
            unitLabel: items[0].quantity_label,
            unitPrice: computedTotal,
            storeOrNote: request.title,
            recordedDate: todayIso,
          });
        }
      }

      await onCompleted();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(request)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="border-[#DFE3E8]">
        <DialogHeader>
          <DialogTitle>How much did you spend?</DialogTitle>
        </DialogHeader>

        {request && (
          <div className="mt-2 space-y-4">
            {hasMultipleCategories && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSplitMode("single")}
                  className={`h-10 rounded-xl border px-3 text-xs font-medium transition-colors sm:text-sm ${
                    splitMode === "single"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  One Total Bill
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode("split")}
                  className={`h-10 rounded-xl border px-3 text-xs font-medium transition-colors sm:text-sm ${
                    splitMode === "split"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  Split by Category
                </button>
              </div>
            )}

            {/* Amount Display */}
            {splitMode === "single" || !hasMultipleCategories ? (
              <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] px-4 py-3 text-center">
                <p className="text-xs font-medium text-[#000000]">
                  Total Spent ({request.title})
                </p>
                <p className="mt-1 text-4xl font-medium tracking-tight text-[#000000]">
                  ₹{singleTotal || "0"}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#000000]">
                  Tap a category below to enter its amount:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {uniqueCategories.map((cat) => {
                    const isActive = activeCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`flex min-h-[54px] flex-col justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          isActive
                            ? "border-[#390099] bg-[#390099]/10"
                            : "border-[#DFE3E8] bg-[#F8F9FA]"
                        }`}
                      >
                        <span className="truncate text-xs font-medium text-[#000000]">
                          {cat}
                        </span>
                        <span className="text-lg font-medium text-[#000000]">
                          ₹{categoryTotals[cat] || "0"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-right text-sm font-medium text-[#9e0059]">
                  Combined Total: {formatCurrency(computedTotal)}
                </p>
              </div>
            )}

            {/* Oversized Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2">
              {KEYPAD_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypadPress(key)}
                  className={`flex min-h-[52px] items-center justify-center rounded-xl border border-[#DFE3E8] text-xl font-medium transition-colors active:scale-[0.98] ${
                    key === "C"
                      ? "bg-[#ff0054]/10 text-[#ff0054]"
                      : key === "DEL"
                      ? "bg-[#F8F9FA] text-[#000000]"
                      : "bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]"
                  }`}
                >
                  {key === "DEL" ? <Delete className="h-5 w-5" /> : key}
                </button>
              ))}
            </div>

            {/* Payment Method */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#000000]">
                How did you pay?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-colors sm:text-sm ${
                    paymentMethod === "cash"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("bank")}
                  className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-colors sm:text-sm ${
                    paymentMethod === "bank"
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  <Landmark className="h-4 w-4" />
                  Bank / UPI
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                {error}
              </div>
            )}

            <Button
              type="button"
              variant="green"
              size="lg"
              className="w-full"
              disabled={saving || computedTotal <= 0}
              onClick={handleConfirm}
            >
              <Check className="h-5 w-5" />
              {saving
                ? "Logging Expense..."
                : `Done & Log ${formatCurrency(computedTotal)}`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
