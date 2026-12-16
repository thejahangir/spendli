"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  Landmark,
  Lock,
  Paperclip,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type {
  BudgetJar,
  Expense,
  Household,
  PaymentMethod,
  PriceBookEntry,
  Profile,
} from "@/types/database";
import {
  createRecordId,
  formatExactAmount,
  getAddAgainChips,
  type AddAgainChip,
} from "@/lib/add-spend-helpers";
import {
  findBudgetForSpend,
  findSubCategory,
  getQuantityOptions,
  getSpendCategory,
  SPEND_CATEGORIES,
  toSpendCategory,
} from "@/lib/spend-categories";
import { getCategoryTheme } from "@/lib/category-theme";
import {
  adjustHouseholdBalances,
  deductPurseForExpense,
} from "@/lib/household-actions";
import {
  compareItemPrice,
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import {
  formatCurrency,
  formatShortDate,
  getMonthRange,
  getTodayIso,
} from "@/lib/utils";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { AskHint } from "@/components/big-spends/ask-hint";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import { BillPhotoCard } from "@/components/bill-photo-card";
import { CategoryIcon } from "@/components/category-icon";
import { PriceMemoryCard } from "@/components/price-memory-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import { Input } from "@/components/ui/input";
import { AmountWords, MoneyField } from "@/components/ui/money-field";
import { Label } from "@/components/ui/label";
import { SelectMenu } from "@/components/ui/select-menu";
import { Switch } from "@/components/ui/switch";
import { Collapse } from "@/components/ui/collapse";

/** How Add Spend opens from a shortcut or with a picture from another app */
export interface AddStart {
  id: number;
  photo?: File;
  /** A picture was shared, but it did not arrive */
  photoMissing?: boolean;
  /** A big spend the family was asked about, and that is bought now */
  ask?: { id: string; what: string; amount: number };
}

interface AddTabProps {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  priceBookEntries?: PriceBookEntry[];
  /** Newest first */
  recentExpenses?: Expense[];
  /** Budget the person came from, picked already */
  startJarId?: string | null;
  /** Opens the bill photo part right away */
  startScan?: AddStart | null;
  onExpenseAdded: () => Promise<void>;
}

interface SavedSpend {
  id: string;
  amount: number;
  label: string;
  paymentMethod: PaymentMethod;
  balanceUpdated: boolean;
  warnings: string[];
  undoExtras: () => Promise<void>;
}

const DEFAULT_CATEGORY = SPEND_CATEGORIES[0].label;

const pillClass = (active: boolean) =>
  `min-h-[40px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
    active
      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
      : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
  }`;

export function AddTab({
  profile,
  household,
  jars,
  priceBookEntries = [],
  recentExpenses = [],
  startJarId = null,
  startScan = null,
  onExpenseAdded,
}: AddTabProps) {
  const [entryMode, setEntryMode] = useState<"quick" | "scan">(
    startScan && !startScan.ask ? "scan" : "quick"
  );
  const ask = startScan?.ask;
  const bigSpends = useBigSpends();
  // The question is closed when this is saved, and only once
  const askIdRef = useRef(ask?.id);
  const [amount, setAmount] = useState(ask ? String(ask.amount) : "");
  const startJar = jars.find((j) => j.id === startJarId);
  const [category, setCategory] = useState(() =>
    startJar
      ? toSpendCategory(startJar.name)
      : ask
        ? toSpendCategory("", ask.what)
        : DEFAULT_CATEGORY
  );
  const [jarId, setJarId] = useState(
    () =>
      startJar?.id ?? findBudgetForSpend(category, ask?.what ?? "", jars)
  );
  // Once the person picks a budget, tapping an item does not change it
  const [jarIsPicked, setJarIsPicked] = useState(Boolean(startJar));
  const [subCategory, setSubCategory] = useState(
    () => getSpendCategory(category).subCategories[0].name
  );
  const [item, setItem] = useState(ask?.what ?? "");
  // A name the person typed (or read from their bill) is never replaced by a tap
  const [itemIsTyped, setItemIsTyped] = useState(Boolean(ask));
  const [quantity, setQuantity] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank");
  // null means "today", so a page left open overnight never saves yesterday's date
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const [billFile, setBillFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(
    startScan?.photoMissing
      ? "The picture did not come through. Please choose it from your gallery."
      : null
  );
  // The picture shows a phone payment, not a paper bill
  const [isPayment, setIsPayment] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedSpend | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const amountRef = useRef<HTMLInputElement>(null);
  const scanRunRef = useRef(0);
  // Same id on every retry, so trying again can never create a second entry
  const draftIdRef = useRef<string | null>(null);
  const paymentReadyRef = useRef(false);

  // Start with the last used way of paying. Runs once so live updates from
  // family members never change what the person has picked.
  useEffect(() => {
    if (paymentReadyRef.current) return;
    paymentReadyRef.current = true;
    const last =
      window.localStorage.getItem(
        `spendli_last_payment_method_${profile.id}`
      ) ?? recentExpenses.find((e) => e.user_id === profile.id)?.payment_method;
    if (last === "cash" || last === "bank") setPaymentMethod(last);
  }, [profile.id, recentExpenses]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const todayIso = getTodayIso();
  const expenseDate = pickedDate || todayIso;
  const numericAmount = Number(amount);
  const hasAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const selectedJar = jars.find((j) => j.id === jarId) ?? null;
  const quantityOptions = getQuantityOptions(category, item);
  const unit = quantityOptions.length > 0 ? quantity.trim() : "";
  const subCategories = getSpendCategory(category).subCategories;
  const activeSub =
    subCategories.find((s) => s.name === subCategory) ?? subCategories[0];
  const paymentLabel = paymentMethod === "cash" ? "Cash" : "Bank";

  const addAgainChips = useMemo(
    () => getAddAgainChips(recentExpenses, jars),
    [recentExpenses, jars]
  );

  const spentByJar = useMemo(() => {
    const { startIso, endIso } = getMonthRange();
    const totals = new Map<string, number>();
    for (const e of recentExpenses) {
      if (e.is_private || !e.jar_id) continue;
      if (e.expense_date < startIso || e.expense_date > endIso) continue;
      totals.set(
        e.jar_id,
        (totals.get(e.jar_id) ?? 0) + Number(e.amount || 0)
      );
    }
    return totals;
  }, [recentExpenses]);

  function budgetLeft(jar: BudgetJar): number | null {
    const limit = Number(jar.monthly_limit || 0);
    return limit > 0 ? limit - (spentByJar.get(jar.id) ?? 0) : null;
  }

  function describeLeft(left: number | null): string | undefined {
    if (left === null) return undefined;
    return left >= 0
      ? `${formatCurrency(left)} left`
      : `${formatCurrency(-left)} over`;
  }

  const budgetHint = (() => {
    if (!selectedJar) return "This spend will not count in any one budget.";
    if (isPrivate) return "Private spends do not use up family budgets.";
    const month = getMonthRange();
    if (expenseDate < month.startIso || expenseDate > month.endIso) {
      return "This date is not in the current month.";
    }
    const left = budgetLeft(selectedJar);
    if (left === null) return "No monthly limit is set for this budget.";
    return hasAmount
      ? `After this spend: ${describeLeft(left - numericAmount)}`
      : `${describeLeft(left)} this month`;
  })();
  const goesOverBudget =
    /\bover\b/.test(budgetHint) && !isPrivate && selectedJar !== null;

  const priceMatch = hasAmount
    ? compareItemPrice(
        priceBookEntries,
        item.trim() || category,
        numericAmount,
        unit || undefined
      )
    : null;

  function showCategory(next: string, nextItem: string) {
    const sub =
      findSubCategory(next, nextItem) ?? getSpendCategory(next).subCategories[0];
    setCategory(next);
    setSubCategory(sub.name);
    setQuantity("");
  }

  function selectCategory(next: string) {
    if (next === category) return;
    const keptItem = itemIsTyped ? item : "";
    showCategory(next, keptItem);
    setItem(keptItem);
    setJarId(findBudgetForSpend(next, keptItem, jars));
    setJarIsPicked(false);
  }

  function selectSubCategory(next: string) {
    if (next === activeSub.name) return;
    setSubCategory(next);
    // A tapped item belongs to the old list, so it must not stay picked unseen
    if (!itemIsTyped && item) selectItem(item);
  }

  function selectItem(next: string) {
    const nextItem = item === next ? "" : next;
    setItem(nextItem);
    setItemIsTyped(false);
    setQuantity("");
    if (!jarIsPicked) setJarId(findBudgetForSpend(category, nextItem, jars));
  }

  function addAgain(chip: AddAgainChip) {
    setItem(chip.item);
    setItemIsTyped(false);
    showCategory(chip.category, chip.item);
    setJarId(chip.jarId);
    setJarIsPicked(false);
    setIsPrivate(chip.isPrivate);
    setError(null);
    if (chip.amount) setAmount(String(chip.amount));
    else amountRef.current?.focus();
  }

  function removePhoto() {
    scanRunRef.current += 1;
    setScanning(false);
    setBillFile(null);
    setPreviewUrl(null);
    setScanMessage(null);
    setScanError(null);
    setIsPayment(false);
  }

  async function readBill(file: File) {
    const run = (scanRunRef.current += 1);
    setScanning(true);
    setScanMessage(null);
    setScanError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append(
        "jars",
        JSON.stringify(jars.map((j) => ({ id: j.id, name: j.name })))
      );
      const res = await fetch("/api/scan-bill", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      // Photo was removed or replaced while we were reading it
      if (run !== scanRunRef.current) return;
      if (!res.ok) throw new Error("scan failed");

      const foundAmount = Number(data.amount) || 0;
      const foundCategory = toSpendCategory(data.category || "", data.note);
      const payment: string | null = data.payment ?? null;
      setIsPayment(payment === "done");
      if (payment && payment !== "done") {
        setScanError(
          payment === "received"
            ? "This looks like money you received, so it is not a spend."
            : payment === "failed"
              ? "This payment did not go through, so there is nothing to add."
              : "This payment is still waiting. Add it once the money has gone."
        );
        return;
      }
      if (payment) setPaymentMethod("bank");
      if (foundAmount > 0) setAmount(String(foundAmount));
      if (data.expense_date) {
        setPickedDate(data.expense_date === todayIso ? null : data.expense_date);
      }
      showCategory(foundCategory, data.note || "");
      setJarId(
        data.suggested_jar_id ||
          findBudgetForSpend(foundCategory, data.note || "", jars)
      );
      setJarIsPicked(false);
      if (data.note) {
        setItem(String(data.note).slice(0, 80));
        setItemIsTyped(true);
      }
      const twin =
        payment &&
        recentExpenses.find(
          (e) =>
            Number(e.amount) === foundAmount &&
            e.expense_date === (data.expense_date || todayIso)
        );
      if (foundAmount > 0 && twin) {
        setScanError(
          `Is this added already? There is a spend of ${formatExactAmount(
            foundAmount
          )} on the same day: ${twin.note || twin.category}.`
        );
      } else if (foundAmount > 0) {
        setScanMessage(
          data.message ||
            `Found ${formatExactAmount(foundAmount)} for ${
              data.note || foundCategory
            }. Please check the details below, then save.`
        );
      } else {
        setScanError(
          "We could not find the total on this bill. Please type the amount below."
        );
      }
    } catch {
      if (run !== scanRunRef.current) return;
      setScanError(
        "We could not read this photo. Try again, or type the details below."
      );
    } finally {
      if (run === scanRunRef.current) setScanning(false);
    }
  }

  function handlePhoto(file: File) {
    setBillFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    readBill(file);
  }

  const sharedPhoto = startScan?.photo;
  const sharedReadRef = useRef(false);
  useEffect(() => {
    if (!sharedPhoto || sharedReadRef.current) return;
    sharedReadRef.current = true;
    handlePhoto(sharedPhoto);
    // Only once, when the page opens with a picture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedPhoto]);

  function resetForm() {
    draftIdRef.current = null;
    setAmount("");
    setItem("");
    setItemIsTyped(false);
    setQuantity("");
    setPickedDate(null);
    setIsPrivate(false);
    setIsRecurring(false);
    setMoreOpen(false);
    setJarId(findBudgetForSpend(category, "", jars));
    setJarIsPicked(false);
    setEntryMode("quick");
    removePhoto();
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setNotice(null);
    if (!hasAmount) {
      setError("Please enter how much you paid.");
      amountRef.current?.focus();
      return;
    }

    setSaving(true);
    const itemName = item.trim();
    const label = itemName || category;
    const warnings: string[] = [];
    const supabase = createClient();
    const id = (draftIdRef.current ??= createRecordId());

    // Step 1: save the spend itself. Only a failure here means "not saved".
    try {
      let receiptPath: string | null = null;
      if (billFile) {
        const ext = billFile.name.split(".").pop() || "jpg";
        const path = `${household.id}/${profile.id}/${Date.now()}.${ext}`;
        const uploaded = await supabase.storage
          .from("receipts")
          .upload(path, billFile, { upsert: false })
          .then((r) => !r.error)
          .catch(() => false);
        if (uploaded) receiptPath = path;
        else warnings.push("The bill photo could not be saved.");
      }

      const { error: saveError } = await supabase.from("expenses").upsert(
        {
          id,
          household_id: household.id,
          jar_id: selectedJar?.id ?? null,
          user_id: profile.id,
          amount: numericAmount,
          category,
          note: itemName || null,
          receipt_url: receiptPath,
          expense_date: expenseDate,
          is_recurring: isRecurring,
          is_private: isPrivate,
          payment_method: paymentMethod,
        },
        { onConflict: "id" }
      );
      if (saveError) throw saveError;
    } catch {
      setError(
        "Could not save. Check your internet and tap Save again. It will not be added twice."
      );
      setSaving(false);
      return;
    }

    // Step 2: the spend is saved. Problems below are shown as notes, never as "not saved".
    window.localStorage.setItem(
      `spendli_last_payment_method_${profile.id}`,
      paymentMethod
    );
    if (askIdRef.current) {
      // When this fails, the question stays on Home and can be closed there
      void bigSpends?.close(askIdRef.current, "bought").catch(() => {});
      askIdRef.current = undefined;
    }

    let balanceUpdated = false;
    try {
      balanceUpdated = await deductPurseForExpense(
        household,
        numericAmount,
        paymentMethod
      );
    } catch {
      // Reported just below
    }
    if (!balanceUpdated) {
      warnings.push("Please check your cash and bank balance.");
    }

    let undoExtras = async () => {};
    // Price Memory, refill reminders and alerts are seen by the whole family,
    // so private spends must never reach them.
    if (!isPrivate) {
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(
          profile.full_name,
          numericAmount,
          category,
          itemName || null,
          id
        ),
      });
      try {
        const undoPantry = await syncPantryCyclesFromPurchase({
          householdId: household.id,
          itemNames: [{ name: label, quantity: unit || undefined }],
          boughtDate: expenseDate,
        });
        undoExtras = undoPantry;
        if (unit || itemName) {
          const priceId = createRecordId();
          await recordPriceBookEntry({
            id: priceId,
            householdId: household.id,
            itemName: label,
            unitLabel: unit || "1 Unit",
            unitPrice: numericAmount,
            storeOrNote: label,
            recordedDate: expenseDate,
          });
          undoExtras = async () => {
            await undoPantry();
            await supabase
              .from("price_book_entries")
              .delete()
              .eq("id", priceId);
          };
        }
      } catch {
        // Only helper data for tips and reminders, so no need to worry the person
      }
    }

    setSaved({
      id,
      amount: numericAmount,
      label,
      paymentMethod,
      balanceUpdated,
      warnings,
      undoExtras,
    });
    resetForm();
    setSaving(false);
    window.scrollTo({ top: 0 });
    await onExpenseAdded().catch(() => {});
  }

  async function handleUndo() {
    if (!saved || undoing) return;
    setUndoing(true);
    try {
      const { data, error: deleteError } = await createClient()
        .from("expenses")
        .delete()
        .eq("id", saved.id)
        .select("id");
      if (deleteError) throw deleteError;

      const summary = `${formatExactAmount(saved.amount)} for ${saved.label}`;
      let message = `${summary} was removed.`;
      // Nothing deleted means it was already removed elsewhere: do not refund twice
      if (data?.length) {
        if (saved.balanceUpdated) {
          const isCash = saved.paymentMethod === "cash";
          const refunded = await adjustHouseholdBalances(household, {
            cashDelta: isCash ? saved.amount : 0,
            bankDelta: isCash ? 0 : saved.amount,
          }).catch(() => false);
          if (!refunded) {
            message += " Please check your cash and bank balance.";
          }
        }
        await saved.undoExtras().catch(() => {});
      }
      setSaved(null);
      setNotice(message);
      await onExpenseAdded().catch(() => {});
    } catch {
      setSaved({
        ...saved,
        warnings: ["Could not undo. Check your internet and try again."],
      });
    } finally {
      setUndoing(false);
    }
  }

  function startAnother() {
    setSaved(null);
    amountRef.current?.focus();
  }

  const moreSummary = [
    pickedDate && pickedDate !== todayIso
      ? formatShortDate(pickedDate)
      : "Today",
    isPrivate ? "Private" : "Shared",
    ...(isRecurring ? ["Monthly"] : []),
  ].join(" • ");

  const saveLabel = saving
    ? "Saving..."
    : scanning
      ? "Reading your bill..."
      : hasAmount
        ? [
            `Save ${formatExactAmount(numericAmount)}`,
            category,
            paymentLabel,
            ...(isPrivate ? ["Private"] : []),
          ].join(" · ")
        : "Save Spend";

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Add Spend"
        detail="Type it in, or let Spendli read a bill photo"
      />

      <div aria-live="polite" className="empty:hidden">
        {saved && (
          <div className="rounded-[22px] border border-[#008000]/30 bg-[#008000]/10 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#008000]" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium text-[#000000]">
                  {formatExactAmount(saved.amount)} for {saved.label} saved
                </p>
                {saved.balanceUpdated && (
                  <p className="text-xs font-normal text-[#000000]/75">
                    Taken from{" "}
                    {saved.paymentMethod === "cash"
                      ? "Cash in Hand"
                      : "Bank / UPI"}
                  </p>
                )}
                {saved.warnings.map((w) => (
                  <p key={w} className="mt-1 text-xs font-medium text-[#ff0054]">
                    {w}
                  </p>
                ))}
              </div>
              <button
                type="button"
                aria-label="Close message"
                onClick={() => setSaved(null)}
                className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/65 hover:bg-[#008000]/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                disabled={undoing}
                onClick={handleUndo}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <RotateCcw className="h-4 w-4" />
                {undoing ? "Removing..." : "Undo"}
              </button>
              <button
                type="button"
                onClick={startAnother}
                className={buttonVariants({ size: "sm" })}
              >
                <Plus className="h-4 w-4" />
                Add another
              </button>
            </div>
          </div>
        )}
        {!saved && notice && (
          <p className="rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-3.5 text-sm font-medium text-[#000000]">
            {notice}
          </p>
        )}
      </div>

      <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-1.5 sm:max-w-md">
        {(["quick", "scan"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={entryMode === mode}
            onClick={() => setEntryMode(mode)}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors ${
              entryMode === mode
                ? "bg-[#390099] text-[#FFFFFF]"
                : "text-[#000000] hover:bg-[#F4F6F8]"
            }`}
          >
            {mode === "scan" && <Sparkles className="h-4 w-4" />}
            {mode === "quick" ? "Quick Tap" : "Snap a Bill"}
          </button>
        ))}
      </div>

      <form
        noValidate
        onSubmit={handleSave}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
        className="space-y-4 sm:space-y-6 lg:grid lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-6 lg:space-y-0"
      >
        <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-7 lg:row-span-2">
          {entryMode === "scan" && (
            <BillPhotoCard
              previewUrl={previewUrl}
              scanning={scanning}
              message={scanMessage}
              error={scanError}
              onFile={handlePhoto}
              onRetry={() => billFile && readBill(billFile)}
              onRemove={removePhoto}
              note={
                isPayment && !isPrivate
                  ? "This picture is kept with the spend, so your family can see it. Tap Remove to leave it out. The details below stay."
                  : null
              }
            />
          )}

          {/* Amount comes first */}
          <Card>
            <CardContent className="space-y-3.5 p-4 pt-4 sm:p-6 sm:pt-6">
              <div className="space-y-1.5">
                <Label htmlFor="amount">How much did you pay?</Label>
                <div className="flex min-h-[64px] items-center gap-2 rounded-2xl border border-[#D1D5DB] bg-[#F8F9FA] px-4 focus-within:border-[#390099] focus-within:ring-2 focus-within:ring-[#390099]/20">
                  <span className="text-3xl font-medium text-[#000000]">
                    ₹
                  </span>
                  <MoneyField
                    ref={amountRef}
                    id="amount"
                    aria-describedby="amount-words"
                    placeholder="0"
                    value={amount}
                    onChange={(next) => {
                      setAmount(next);
                      setError(null);
                    }}
                    className="w-full min-w-0 bg-transparent py-2 text-3xl font-medium tabular-nums text-[#000000] placeholder:text-[#000000]/40 focus:outline-none"
                  />
                </div>
                <AmountWords id="amount-words" value={amount} />
                {priceMatch && (
                  <p
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                      priceMatch.tone === "good"
                        ? "bg-[#008000]/10 text-[#008000]"
                        : priceMatch.tone === "high"
                          ? "bg-[#ff0054]/10 text-[#ff0054]"
                          : "bg-[#F8F9FA] text-[#000000]"
                    }`}
                  >
                    {priceMatch.badgeText}
                  </p>
                )}
              </div>
              {!isPrivate && !ask && (
                <AskHint
                  what={item.trim()}
                  amount={hasAmount ? numericAmount : 0}
                />
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#000000]">
                  Add again
                </p>
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                  {addAgainChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => addAgain(chip)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#390099]/40 bg-[#F8F9FA] px-3.5 text-xs font-medium text-[#000000] transition-colors hover:border-[#390099]"
                    >
                      {chip.isPrivate && (
                        <Lock
                          aria-label="Private"
                          className="h-3.5 w-3.5 text-[#390099]"
                        />
                      )}
                      {chip.label}
                      {chip.amount !== null && (
                        <span className="tabular-nums text-[#390099]">
                          {formatExactAmount(chip.amount)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 pb-2.5 sm:p-6 sm:pb-3">
              <CardTitle>What was it for?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {SPEND_CATEGORIES.map((opt) => {
                  const active = category === opt.label;
                  const theme = getCategoryTheme(opt.label);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectCategory(opt.label)}
                      className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-0.5 py-2 text-center transition-colors ${
                        active
                          ? "border-transparent text-[#FFFFFF] shadow-md"
                          : `${theme.borderClass} bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]`
                      }`}
                      style={
                        active ? { backgroundColor: theme.color } : undefined
                      }
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-xl ${
                          active
                            ? "bg-white/20 text-[#FFFFFF]"
                            : `${theme.bgClass} ${theme.textClass}`
                        }`}
                      >
                        <CategoryIcon name={opt.icon} className="h-4 w-4" />
                      </span>
                      <span className="max-w-full text-[11px] font-medium leading-tight sm:text-sm">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {subCategories.length > 1 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[#000000]">
                    Type of {category === "Bills" ? "bill" : "grocery"}
                  </p>
                  <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                    {subCategories.map((sub) => {
                      const active = sub.name === activeSub.name;
                      return (
                        <button
                          key={sub.name}
                          type="button"
                          aria-pressed={active}
                          onClick={() => selectSubCategory(sub.name)}
                          className={`min-h-[40px] shrink-0 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#390099] bg-[#390099]/10 text-[#390099]"
                              : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#390099]"
                          }`}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="item">Item (optional)</Label>
                <div className="flex flex-wrap gap-2">
                  {activeSub.items.map(({ name }) => (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={item === name}
                      onClick={() => selectItem(name)}
                      className={pillClass(item === name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <Input
                  id="item"
                  placeholder="Or type your own, e.g. Corner shop"
                  value={item}
                  onChange={(e) => {
                    setItem(e.target.value);
                    setItemIsTyped(e.target.value.trim() !== "");
                  }}
                  maxLength={80}
                />
              </div>

              {quantityOptions.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="quantity">Quantity (optional)</Label>
                  <div className="flex flex-wrap gap-2">
                    {quantityOptions.map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        aria-pressed={quantity === qty}
                        onClick={() =>
                          setQuantity(quantity === qty ? "" : qty)
                        }
                        className={pillClass(quantity === qty)}
                      >
                        {qty}
                      </button>
                    ))}
                    <input
                      id="quantity"
                      placeholder="Other"
                      value={
                        quantityOptions.includes(quantity) ? "" : quantity
                      }
                      onChange={(e) => setQuantity(e.target.value)}
                      maxLength={30}
                      className="h-10 w-24 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] focus:border-[#390099] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0 lg:col-span-5">
          <CardContent className="space-y-5 p-4 pt-4 sm:p-6 sm:pt-6">
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#000000]">Paid using</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: "cash",
                      label: "Cash in Hand",
                      icon: Banknote,
                      balance: household.cash_in_hand_balance,
                    },
                    {
                      id: "bank",
                      label: "Bank / UPI",
                      icon: Landmark,
                      balance: household.bank_balance,
                    },
                  ] as const
                ).map(({ id, label, icon: Icon, balance }) => {
                  const active = paymentMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPaymentMethod(id)}
                      className={`flex min-h-[60px] flex-col items-start justify-center gap-0.5 rounded-2xl border px-3.5 py-2 text-left transition-colors ${
                        active
                          ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                          : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-medium sm:text-sm">
                        <Icon className="h-4 w-4 shrink-0" />
                        {label}
                      </span>
                      <span className="text-xs font-normal tabular-nums opacity-85">
                        {formatCurrency(Number(balance || 0))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-[#000000]">
                Goes into budget
              </p>
              <SelectMenu
                ariaLabel="Choose a budget"
                value={selectedJar?.id ?? ""}
                onChange={(id) => {
                  setJarId(id);
                  setJarIsPicked(true);
                }}
                icon={<Wallet className="h-4 w-4 shrink-0 text-[#390099]" />}
                options={[
                  ...jars.map((jar) => ({
                    value: jar.id,
                    label: jar.name,
                    hint: describeLeft(budgetLeft(jar)),
                  })),
                  { value: "", label: "No budget" },
                ]}
              />
              <p
                className={`text-xs ${
                  goesOverBudget
                    ? "font-medium text-[#ff0054]"
                    : "font-normal text-[#000000]/75"
                }`}
              >
                {budgetHint}
              </p>
            </div>

            <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA]">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-controls="more-details"
                onClick={() => setMoreOpen((prev) => !prev)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 text-left"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-[#000000]">
                  <SlidersHorizontal className="h-4 w-4 text-[#390099]" />
                  More details
                </span>
                <span className="flex items-center gap-2 text-xs font-normal text-[#000000]/75">
                  {moreSummary}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      moreOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              <Collapse open={moreOpen} id="more-details">
                <div
                  className="space-y-4 border-t border-dashed border-[#DFE3E8] px-4 pb-4 pt-3.5"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="expenseDate">Date</Label>
                    <Input
                      id="expenseDate"
                      type="date"
                      value={expenseDate}
                      onChange={(e) => setPickedDate(e.target.value || null)}
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium text-[#000000]">
                      Who can see this?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: false, label: "Shared Family", icon: Users },
                        { value: true, label: "Private Pocket", icon: Lock },
                      ].map(({ value, label, icon: Icon }) => (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={isPrivate === value}
                          onClick={() => setIsPrivate(value)}
                          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors sm:text-sm ${
                            isPrivate === value
                              ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                              : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000]"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <Repeat className="h-4 w-4 shrink-0 text-[#390099]" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#000000]">
                          Repeats every month?
                        </p>
                        <p className="text-xs font-normal text-[#000000]/75">
                          Reminds you next month
                        </p>
                      </div>
                    </div>
                    <Switch
                      aria-label="Repeats every month"
                      checked={isRecurring}
                      onCheckedChange={setIsRecurring}
                    />
                  </div>
                </div>
              </Collapse>
            </div>

            {entryMode === "quick" && billFile && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#390099]/10 pl-3.5 text-xs font-medium text-[#390099]">
                <span className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4" />
                  Bill photo attached
                </span>
                <button
                  type="button"
                  onClick={removePhoto}
                  className="min-h-[44px] px-3.5 underline-offset-4 hover:underline"
                >
                  Remove
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* On phones it floats just above the bottom menu, but only once there is
            something to save, so it does not cover the choices before that */}
        <div
          className={`z-30 space-y-2 md:static lg:col-span-5 ${
            hasAmount || error ? "sticky bottom-[96px]" : ""
          }`}
        >
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#ff0054]/40 bg-[#FFFFFF] p-3 text-sm font-medium text-[#ff0054] shadow-md"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={saving || scanning}
            className="w-full md:min-h-[44px] md:text-[15px] shadow-[0_10px_24px_-6px_rgba(57,0,153,0.55)] disabled:opacity-100 disabled:brightness-75"
          >
            <span className="truncate">{saveLabel}</span>
          </Button>
        </div>
      </form>

      <PriceMemoryCard entries={priceBookEntries} />
    </div>
  );
}
