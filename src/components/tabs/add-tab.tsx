"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Camera,
  CheckCircle2,
  ChevronDown,
  Landmark,
  Lock,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import type {
  BudgetJar,
  Expense,
  Household,
  PaymentMethod,
  PriceBookEntry,
  Profile,
} from "@/types/database";
import { QUICK_TAP_CATEGORIES } from "@/lib/constants";
import { getCategoryTheme } from "@/lib/category-theme";
import { deductPurseForExpense } from "@/lib/household-actions";
import {
  compareItemPrice,
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { getTodayIso } from "@/lib/utils";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { CategoryIcon } from "@/components/category-icon";
import { PriceMemoryCard } from "@/components/price-memory-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface AddTabProps {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  priceBookEntries?: PriceBookEntry[];
  recentExpenses?: Expense[];
  onExpenseAdded: () => Promise<void>;
}

const FALLBACK_QUICK_CHIPS: Array<{ label: string; category: string }> = [
  { label: "Milk", category: "Milk" },
  { label: "Groceries", category: "Groceries" },
  { label: "Vegetables", category: "Groceries" },
  { label: "Fuel", category: "Others" },
  { label: "Medicines", category: "Medical" },
];

const SUB_ITEMS_BY_CATEGORY: Record<string, string[]> = {
  Groceries: [
    "Rice",
    "Atta",
    "Cooking Oil",
    "Sugar",
    "Tea",
    "Vegetables",
    "Fruits",
    "Dal",
    "Others",
  ],
  Rent: ["House Rent", "Maintenance", "Society Charge", "Others"],
  Electricity: [
    "Electricity Bill",
    "Gas Cylinder",
    "WiFi / Broadband",
    "Mobile Recharge",
    "DTH / Cable",
    "Water Bill",
    "Others",
  ],
  Milk: ["Milk", "Curd", "Paneer", "Butter", "Eggs", "Bread", "Others"],
  Maid: ["Maid", "Cook", "Driver", "Watchman", "Car Wash", "Others"],
  Medical: ["Medicines", "Doctor Visit", "Lab Test", "Health Checkup", "Others"],
  "School Fees": [
    "School Fees",
    "Tuition",
    "Books & Bags",
    "School Bus",
    "Others",
  ],
  Others: ["Netflix", "Detergent", "Dishwash", "Fuel", "Eating Out", "Others"],
};

const QUICK_QUANTITY_PILLS = [
  "250g",
  "500g",
  "1 kg",
  "5 kg",
  "15 kg",
  "1 L",
  "2 L",
  "5 L",
  "1 Pack",
  "1 Cylinder",
  "1 Month",
];

function findMatchingJarId(
  hints: string[],
  jars: BudgetJar[]
): string | null {
  if (!jars.length) return null;
  for (const jar of jars) {
    const lower = jar.name.toLowerCase();
    if (hints.some((hint) => lower.includes(hint))) {
      return jar.id;
    }
  }
  return jars[0].id;
}

export function AddTab({
  profile,
  household,
  jars,
  priceBookEntries = [],
  recentExpenses = [],
  onExpenseAdded,
}: AddTabProps) {
  const [entryMode, setEntryMode] = useState<"quick" | "scan">("quick");
  const [selectedCategory, setSelectedCategory] = useState(
    QUICK_TAP_CATEGORIES[0].label
  );
  const [selectedSubItem, setSelectedSubItem] = useState<string | null>(null);
  const [selectedJarId, setSelectedJarId] = useState<string>(
    findMatchingJarId(QUICK_TAP_CATEGORIES[0].jarHints, jars) || ""
  );
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [expenseDate, setExpenseDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank");
  const [isPrivate, setIsPrivate] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);

  // Smart default for payment mode: last used in localStorage or latest household entry
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(
        `spendli_last_payment_method_${profile.id}`
      );
      if (saved === "cash" || saved === "bank") {
        setPaymentMethod(saved);
        return;
      }
    }
    const mineLatest = recentExpenses.find((e) => e.user_id === profile.id);
    if (mineLatest?.payment_method === "cash" || mineLatest?.payment_method === "bank") {
      setPaymentMethod(mineLatest.payment_method);
    }
  }, [profile.id, recentExpenses]);

  const quickPickChips = useMemo(() => {
    const counts = new Map<
      string,
      { label: string; category: string; count: number }
    >();
    for (const exp of recentExpenses) {
      const label = (exp.note || exp.category || "").trim();
      if (!label || label.length > 26) continue;
      const key = label.toLowerCase();
      const existing = counts.get(key) || {
        label,
        category: exp.category || "Others",
        count: 0,
      };
      existing.count += 1;
      counts.set(key, existing);
    }
    const topRecent = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map(({ label, category }) => ({ label, category }));

    return topRecent.length >= 3 ? topRecent : FALLBACK_QUICK_CHIPS;
  }, [recentExpenses]);

  function handleApplyQuickChip(chip: { label: string; category: string }) {
    setNote(chip.label);
    const matchedCat = QUICK_TAP_CATEGORIES.find(
      (c) => c.label.toLowerCase() === chip.category.toLowerCase()
    );
    if (matchedCat) {
      setSelectedCategory(matchedCat.label);
      const matchedJar = findMatchingJarId(matchedCat.jarHints, jars);
      if (matchedJar) setSelectedJarId(matchedJar);
    } else {
      // Infer category from keyword if historical label differs
      const lower = chip.label.toLowerCase();
      const inferred =
        /milk|curd|bread|egg/.test(lower)
          ? QUICK_TAP_CATEGORIES.find((c) => c.label === "Milk")
          : /med|tablet|doctor|pharma/.test(lower)
          ? QUICK_TAP_CATEGORIES.find((c) => c.label === "Medical")
          : /maid|cook|clean/.test(lower)
          ? QUICK_TAP_CATEGORIES.find((c) => c.label === "Maid")
          : /electric|wifi|gas|bill/.test(lower)
          ? QUICK_TAP_CATEGORIES.find((c) => c.label === "Electricity")
          : /rent/.test(lower)
          ? QUICK_TAP_CATEGORIES.find((c) => c.label === "Rent")
          : QUICK_TAP_CATEGORIES.find((c) => c.label === "Groceries");
      if (inferred) {
        setSelectedCategory(inferred.label);
        const matchedJar = findMatchingJarId(inferred.jarHints, jars);
        if (matchedJar) setSelectedJarId(matchedJar);
      }
    }
  }

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [billFile, setBillFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanBanner, setScanBanner] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleSelectQuickTap(opt: (typeof QUICK_TAP_CATEGORIES)[number]) {
    setSelectedCategory(opt.label);
    setSelectedSubItem(null);
    const matchedJarId = findMatchingJarId(opt.jarHints, jars);
    if (matchedJarId) setSelectedJarId(matchedJarId);
    setNote(opt.defaultNote);
  }

  function handleSelectSubItem(subItem: string) {
    if (selectedSubItem === subItem) {
      setSelectedSubItem(null);
      return;
    }
    setSelectedSubItem(subItem);
    setNote(subItem === "Others" ? "" : subItem);
  }

  function handleSelectQuantity(qty: string) {
    setUnitLabel((prev) => (prev === qty ? "" : qty));
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setError(null);
    setScanBanner(null);
    setBillFile(file);
    setPreviewUrl(URL.createObjectURL(file));

    setScanning(true);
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
      if (!res.ok) {
        setError(data.error || "Could not read this photo.");
        return;
      }

      if (data.amount) setAmount(String(data.amount));
      if (data.expense_date) setExpenseDate(data.expense_date);
      if (data.category) setSelectedCategory(data.category);
      if (data.suggested_jar_id) setSelectedJarId(data.suggested_jar_id);
      if (data.note) setNote(data.note);

      setScanBanner(
        data.message ||
          `AI filled in ₹${data.amount || 0} for ${
            data.suggested_jar_name || data.category
          }. Review and tap Save.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to scan bill image."
      );
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Please enter an amount greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      let receiptPath: string | null = null;

      if (billFile) {
        const ext = billFile.name.split(".").pop() || "jpg";
        const filePath = `${household.id}/${profile.id}/${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("receipts")
          .upload(filePath, billFile, { upsert: false });

        if (!uploadErr) {
          receiptPath = filePath;
        }
      }

      const { error: insertError } = await supabase.from("expenses").insert({
        household_id: household.id,
        jar_id: selectedJarId || null,
        user_id: profile.id,
        amount: numericAmount,
        category: selectedCategory,
        note: note.trim() || null,
        receipt_url: receiptPath,
        expense_date: expenseDate || getTodayIso(),
        is_recurring: isRecurring,
        is_private: isPrivate,
        payment_method: paymentMethod,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `spendli_last_payment_method_${profile.id}`,
          paymentMethod
        );
      }

      await deductPurseForExpense(household, numericAmount, paymentMethod);

      if (!isPrivate) {
        pushFamilyAlert({
          householdId: household.id,
          ...expensePhoneAlert(
            profile.full_name,
            numericAmount,
            selectedCategory,
            note.trim() || null
          ),
        });
      }

      const effectiveDate = expenseDate || getTodayIso();
      const itemTitle = note.trim() || selectedCategory;
      await syncPantryCyclesFromPurchase({
        householdId: household.id,
        itemNames: [
          {
            name: itemTitle,
            quantity: unitLabel.trim() || undefined,
          },
        ],
        boughtDate: effectiveDate,
      });

      if (unitLabel.trim() || note.trim()) {
        await recordPriceBookEntry({
          householdId: household.id,
          itemName: itemTitle,
          unitLabel: unitLabel.trim() || "1 Unit",
          unitPrice: numericAmount,
          storeOrNote: note.trim() || selectedCategory,
          recordedDate: effectiveDate,
        });
      }

      setAmount("");
      setNote("");
      setUnitLabel("");
      setSelectedSubItem(null);
      setBillFile(null);
      setPreviewUrl(null);
      setScanBanner(null);
      setIsRecurring(false);
      setSuccessMessage("Expense saved!");
      await onExpenseAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Add Spend</h2>
        <p className="text-sm font-normal text-[#000000]">
          Tap a category or snap a bill photo to save quickly
        </p>
      </div>

      {/* Segmented Mode Switcher */}
      <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] p-1.5 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.05)] sm:max-w-md">
        <button
          type="button"
          onClick={() => setEntryMode("quick")}
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
            entryMode === "quick"
              ? "bg-gradient-to-r from-[#390099] to-[#9e0059] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#000000] hover:bg-[#F4F6F8]"
          }`}
        >
          Quick Tap
        </button>

        <button
          type="button"
          onClick={() => setEntryMode("scan")}
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
            entryMode === "scan"
              ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#9e0059] hover:bg-[#9e0059]/5"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Snap a Bill
        </button>
      </div>

      {/* Fluid 12-Column Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Category Grid OR Snap-a-Bill */}
        <div className="lg:col-span-5">
          {entryMode === "scan" ? (
            <Card className="h-full">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9e0059] px-3 py-1 text-xs font-medium text-[#FFFFFF]">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Bill Scanner
                  </span>
                </div>
                <CardTitle className="pt-1">
                  Snap handwritten or printed bills
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                  className="flex min-h-[160px] w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#9e0059]/40 bg-[#F4F6F8] p-6 text-center transition-colors hover:bg-[#9e0059]/5 disabled:opacity-60"
                >
                  {scanning ? (
                    <>
                      <Sparkles className="h-8 w-8 animate-pulse text-[#9e0059]" />
                      <span className="text-base font-medium text-[#000000]">
                        Reading your bill...
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#9e0059] text-[#FFFFFF]">
                        <Camera className="h-6 w-6" />
                      </div>
                      <span className="text-base font-medium text-[#000000]">
                        Take a Photo or Upload Slip
                      </span>
                      <span className="flex items-center gap-1.5 text-sm font-normal text-[#000000]/70">
                        <Upload className="h-4 w-4 text-[#9e0059]" />
                        Grocery slip, milk card, or store receipt
                      </span>
                    </>
                  )}
                </button>

                {previewUrl && (
                  <div className="overflow-hidden rounded-xl border border-[#919EAB]/20 bg-[#F4F6F8] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Receipt preview"
                      className="max-h-56 w-full rounded-lg object-contain"
                    />
                  </div>
                )}

                {scanBanner && (
                  <div className="rounded-xl border border-[#9e0059]/35 bg-[#9e0059]/5 p-3 text-sm font-medium text-[#9e0059]">
                    {scanBanner}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full">
              <CardHeader className="p-4 pb-2.5 sm:p-6 sm:pb-3">
                <CardTitle>1. What did you spend on?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3.5 p-4 pt-0 sm:p-6 sm:pt-0">
                <div className="grid grid-cols-4 gap-2 sm:gap-3 lg:grid-cols-2">
                  {QUICK_TAP_CATEGORIES.map((opt) => {
                    const active = selectedCategory === opt.label;
                    const theme = getCategoryTheme(opt.label);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectQuickTap(opt)}
                        className={`flex min-h-[66px] sm:min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1.5 py-2 sm:p-3 text-center transition-all ${
                          active
                            ? "border-transparent text-[#FFFFFF] shadow-md"
                            : `${theme.borderClass} bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA]`
                        }`}
                        style={
                          active
                            ? { backgroundColor: theme.color }
                            : undefined
                        }
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8 ${
                            active
                              ? "bg-white/20 text-[#FFFFFF]"
                              : `${theme.bgClass} ${theme.textClass}`
                          }`}
                        >
                          <CategoryIcon
                            name={opt.icon}
                            className="h-4 w-4 sm:h-4.5 sm:w-4.5 shrink-0"
                          />
                        </span>
                        <span className="max-w-full truncate text-[11px] sm:text-sm font-medium leading-tight">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Sub-Items Tray */}
                <div className="space-y-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-2.5 sm:p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-[#000000] sm:text-xs">
                      {selectedCategory} items
                    </p>
                    <span className="text-[11px] font-normal text-[#000000]/65">
                      Optional quick pick
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(SUB_ITEMS_BY_CATEGORY[selectedCategory] || []).map(
                      (subItem) => {
                        const isPicked = selectedSubItem === subItem;
                        return (
                          <button
                            key={subItem}
                            type="button"
                            onClick={() => handleSelectSubItem(subItem)}
                            className={`min-h-[28px] rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            isPicked
                              ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                              : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                          }`}
                          >
                            {subItem}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Compact Quantity Pills */}
                <div className="space-y-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-2.5 sm:p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-[#000000] sm:text-xs">
                      Quantity
                    </p>
                    {unitLabel && (
                      <span className="rounded-full bg-[#390099]/10 px-2 py-0.5 text-[11px] font-medium text-[#390099]">
                        {unitLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_QUANTITY_PILLS.map((qty) => {
                      const activeQty = unitLabel === qty;
                      return (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => handleSelectQuantity(qty)}
                          className={`min-h-[28px] rounded-lg border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            activeQty
                              ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                              : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                          }`}
                        >
                          {qty}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right 7 Cols: Amount, Budget Jar, Note, Privacy & Save */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle>2. Enter expense details</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveExpense}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.requestSubmit();
                }
              }}
              className="space-y-5"
            >
              {/* Primary Field 1: Amount Input */}
              <div className="space-y-1.5">
                <Label htmlFor="amount">How much did you pay? (₹)</Label>
                <div className="flex min-h-[48px] items-center gap-2 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-4 transition-colors focus-within:border-[#390099] focus-within:ring-2 focus-within:ring-[#390099]/20">
                  <span className="text-lg font-medium text-[#000000]">₹</span>
                  <input
                    id="amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-transparent py-2.5 text-lg font-medium tabular-nums text-[#000000] placeholder:text-[#000000]/40 focus:outline-none"
                    required
                  />
                </div>
                {(() => {
                  const numericAmt = Number(amount);
                  const queryName = note.trim() || selectedCategory;
                  const priceMatch =
                    numericAmt > 0 && queryName
                      ? compareItemPrice(
                          priceBookEntries,
                          queryName,
                          numericAmt,
                          unitLabel.trim() || undefined
                        )
                      : null;
                  if (!priceMatch) return null;
                  const badgeStyle =
                    priceMatch.tone === "good"
                      ? "bg-[#9e0059]/10 text-[#9e0059]"
                      : priceMatch.tone === "high"
                        ? "bg-[#ff0054]/10 text-[#ff0054]"
                        : "bg-[#F8F9FA] text-[#000000]";
                  return (
                    <div
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${badgeStyle}`}
                    >
                      {priceMatch.badgeText}
                    </div>
                  );
                })()}
              </div>

              {/* Primary Field 2: One-Tap Quick-Pick Chips + Title/Item */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="note">Title / Item</Label>
                  <span className="rounded-full bg-[#1e96fc]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#1e96fc]">
                    Category: {selectedCategory}
                  </span>
                </div>

                {/* Horizontal Scrollable Recent Quick-Pick Chips */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                  {quickPickChips.map((chip) => {
                    const active =
                      note.trim().toLowerCase() === chip.label.toLowerCase();
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleApplyQuickChip(chip)}
                        className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                          active
                            ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                            : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <Input
                  id="note"
                  placeholder="e.g. Milk, Cooking Oil, Electricity bill"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={80}
                />
              </div>

              {/* Progressive Disclosure: Collapsible "More details" Accordion */}
              <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA]">
                <button
                  type="button"
                  aria-expanded={moreDetailsOpen}
                  onClick={() => setMoreDetailsOpen((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[#FFFFFF]/60"
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-[#000000]">
                    <SlidersHorizontal className="h-4 w-4 text-[#1e96fc]" />
                    More details
                  </span>
                  <span className="flex items-center gap-2 text-xs font-normal text-[#000000]/70">
                    <span className="hidden sm:inline">
                      {paymentMethod === "cash" ? "Cash" : "Bank / UPI"} •{" "}
                      {isPrivate ? "Private" : "Shared"}
                      {unitLabel ? ` • ${unitLabel}` : ""}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        moreDetailsOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                <div
                  className={`grid transition-all duration-200 ease-out ${
                    moreDetailsOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="space-y-4 border-t border-dashed border-[#DFE3E8] px-4 pb-4 pt-3.5">
                      {/* Qty / Unit & Date */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="unitLabel">Qty / Unit (Optional)</Label>
                          <Input
                            id="unitLabel"
                            placeholder="e.g. 1 L, 5 kg"
                            value={unitLabel}
                            onChange={(e) => setUnitLabel(e.target.value)}
                            maxLength={30}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="expenseDate">Date</Label>
                          <Input
                            id="expenseDate"
                            type="date"
                            value={expenseDate}
                            onChange={(e) => setExpenseDate(e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Cash vs Bank Purse Toggle */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Paid using?</Label>
                        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-1.5 sm:gap-3">
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("cash")}
                            className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                              paymentMethod === "cash"
                                ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
                            }`}
                          >
                            <Banknote className="h-4 w-4 shrink-0" />
                            <span>Cash in Hand</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("bank")}
                            className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                              paymentMethod === "bank"
                                ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
                            }`}
                          >
                            <Landmark className="h-4 w-4 shrink-0" />
                            <span>Bank / UPI</span>
                          </button>
                        </div>
                      </div>

                      {/* Shared Family vs Private Pocket Toggle */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">
                          Who can see this?
                        </Label>
                        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-1.5 sm:gap-3">
                          <button
                            type="button"
                            onClick={() => setIsPrivate(false)}
                            className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                              !isPrivate
                                ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
                            }`}
                          >
                            <Users className="h-4 w-4 shrink-0" />
                            <span>Shared Family</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsPrivate(true)}
                            className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                              isPrivate
                                ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
                            }`}
                          >
                            <Lock className="h-4 w-4 shrink-0" />
                            <span>Private Pocket</span>
                          </button>
                        </div>
                      </div>

                      {/* Repeats Every Month Switch */}
                      <div className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 py-3 sm:px-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
                            <Repeat className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#000000]">
                              Repeats every month?
                            </p>
                            <p className="truncate text-xs font-normal text-[#000000]/70">
                              Reminds you next month
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0">
                          <Switch
                            checked={isRecurring}
                            onCheckedChange={setIsRecurring}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                  {error}
                </div>
              )}

              {successMessage && (
                <div className="flex items-center gap-2 rounded-xl border border-[#9e0059]/40 bg-[#9e0059]/5 p-3 text-sm font-medium text-[#9e0059]">
                  <CheckCircle2 className="h-5 w-5 text-[#9e0059]" />
                  {successMessage}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                variant={entryMode === "scan" ? "green" : "default"}
                className="w-full"
                disabled={saving || scanning}
              >
                {saving ? "Saving..." : "Save Spend"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Smart Price Book Memory */}
      <PriceMemoryCard entries={priceBookEntries} />
    </div>
  );
}
