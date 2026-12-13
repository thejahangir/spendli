"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Check,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import type {
  BudgetJar,
  Household,
  MarketRequest,
  MarketRequestItem,
  PriceBookEntry,
  Profile,
} from "@/types/database";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { MarketCheckoutModal } from "@/components/market-checkout-modal";
import { PriceMemoryCard } from "@/components/price-memory-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface MarketTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  marketRequests: MarketRequest[];
  priceBookEntries?: PriceBookEntry[];
  onRefresh: () => Promise<void>;
}

interface DraftItem {
  localId: string;
  item_name: string;
  quantity_label: string;
  category: string;
}

const MARKET_CATEGORIES: Array<{
  category: string;
  items: string[];
}> = [
  {
    category: "Milk & Daily",
    items: ["Milk", "Curd", "Bread", "Eggs", "Paneer", "Butter"],
  },
  {
    category: "Vegetables & Fruits",
    items: [
      "Onions",
      "Tomatoes",
      "Potatoes",
      "Coriander",
      "Green Chillies",
      "Bananas",
    ],
  },
  {
    category: "Groceries",
    items: ["Rice", "Atta", "Cooking Oil", "Sugar", "Tea", "Dal"],
  },
  {
    category: "Medical",
    items: ["Fever Tablets", "Bandages", "Cough Syrup", "Pain Balm"],
  },
  {
    category: "Home Needs",
    items: ["Dishwash", "Detergent", "Soap", "Trash Bags"],
  },
  {
    category: "Others",
    items: [],
  },
];

const OTHER_SUB_ITEM = "Others";

const QUANTITY_PILLS = [
  "250g",
  "500g",
  "1 kg",
  "1 L",
  "2 L",
  "1 Pack",
  "2 Packs",
  "1 Dozen",
];

const RUN_TITLES = ["Evening Market Run", "Morning Milk & Bread", "Urgent Needed"];

export function MarketTab({
  profile,
  household,
  members,
  jars,
  marketRequests,
  priceBookEntries = [],
  onRefresh,
}: MarketTabProps) {
  const [subView, setSubView] = useState<"board" | "build">(
    marketRequests.some((r) => r.status !== "completed") ? "board" : "build"
  );

  // Builder state
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [runTitle, setRunTitle] = useState("Evening Market Run");
  const [activeCategory, setActiveCategory] = useState("Milk & Daily");
  const [pendingItemName, setPendingItemName] = useState<string | null>(null);
  const [customItemName, setCustomItemName] = useState("");
  const [customQty, setCustomQty] = useState("1 Pack");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [sending, setSending] = useState(false);

  // Slip OCR state
  const slipInputRef = useRef<HTMLInputElement | null>(null);
  const [scanningSlip, setScanningSlip] = useState(false);
  const [slipNotice, setSlipNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Checkout modal state
  const [checkoutRequest, setCheckoutRequest] = useState<MarketRequest | null>(
    null
  );

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const openRequests = marketRequests.filter((r) => r.status !== "completed");
  const completedRequests = marketRequests.filter(
    (r) => r.status === "completed"
  );

  const currentCatObj =
    MARKET_CATEGORIES.find((c) => c.category === activeCategory) ||
    MARKET_CATEGORIES[0];

  function addDraftItem(name: string, qty: string, category: string) {
    setDraftItems((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        item_name: name,
        quantity_label: qty,
        category,
      },
    ]);
    setPendingItemName(null);
  }

  function handleAddCustomItem(e: React.FormEvent) {
    e.preventDefault();
    if (!customItemName.trim()) return;
    addDraftItem(
      customItemName.trim(),
      customQty.trim() || "1 Pack",
      activeCategory
    );
    setCustomItemName("");
  }

  async function handleSlipSelected(file: File | undefined) {
    if (!file) return;
    setError(null);
    setSlipNotice(null);
    setScanningSlip(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/parse-shopping-slip", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not read handwritten slip.");
        return;
      }

      const extracted = Array.isArray(data.items)
        ? (data.items as Array<{
            item_name: string;
            quantity_label: string;
            category: string;
          }>)
        : [];

      if (extracted.length === 0) {
        setError("No items found on the slip. Please tap items below.");
        return;
      }

      setDraftItems((prev) => [
        ...prev,
        ...extracted.map((it, idx) => ({
          localId: `${Date.now()}-${idx}`,
          item_name: it.item_name,
          quantity_label: it.quantity_label || "1 Pack",
          category: it.category || "Groceries",
        })),
      ]);

      setSlipNotice(
        data.message ||
          `Added ${extracted.length} item${
            extracted.length === 1 ? "" : "s"
          } from your handwritten slip!`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to scan shopping slip."
      );
    } finally {
      setScanningSlip(false);
    }
  }

  async function handleSendMarketList() {
    setError(null);
    if (draftItems.length === 0) {
      setError("Tap at least one item to add to your Bring Home list.");
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      const { data: reqRow, error: reqErr } = await supabase
        .from("market_requests")
        .insert({
          household_id: household.id,
          created_by: profile.id,
          assigned_to: assignedTo,
          title: runTitle.trim() || "Market Run",
          status: "open",
          payment_method: "bank",
        })
        .select("*")
        .single();

      if (reqErr || !reqRow) {
        setError(
          reqErr?.message ||
            "Could not send request. Make sure migration 006_market_requests.sql has been run."
        );
        return;
      }

      const { error: itemsErr } = await supabase
        .from("market_request_items")
        .insert(
          draftItems.map((it) => ({
            request_id: reqRow.id,
            item_name: it.item_name,
            quantity_label: it.quantity_label,
            category: it.category,
            is_bought: false,
          }))
        );

      if (itemsErr) {
        setError(itemsErr.message);
        return;
      }

      pushFamilyAlert({
        householdId: household.id,
        title: `${profile.full_name} asked to Bring Home`,
        body: `${(runTitle.trim() || "Market Run")} • Tap to view items`,
      });
      setDraftItems([]);
      setSlipNotice(null);
      setPendingItemName(null);
      setSubView("board");
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  async function handleToggleItemBought(
    request: MarketRequest,
    item: MarketRequestItem
  ) {
    const nextBought = !item.is_bought;
    const supabase = createClient();

    await supabase
      .from("market_request_items")
      .update({ is_bought: nextBought })
      .eq("id", item.id);

    if (nextBought && request.status === "open") {
      await supabase
        .from("market_requests")
        .update({ status: "in_progress" })
        .eq("id", request.id);
    }

    await onRefresh();
  }

  async function handleDeleteRequest(requestId: string) {
    const supabase = createClient();
    await supabase.from("market_requests").delete().eq("id", requestId);
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Bring Home</h2>
        <p className="text-sm font-normal text-[#000000]">
          Ask family members outside to bring things home
        </p>
      </div>

      {/* Top Segmented Mode Switcher */}
      <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-1.5 shadow-[0_0_2px_0_rgba(145,158,171,0.18),0_10px_20px_-4px_rgba(145,158,171,0.10)] sm:max-w-md">
        <button
          type="button"
          onClick={() => setSubView("board")}
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
            subView === "board"
              ? "bg-[#1e96fc] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
          }`}
        >
          <ShoppingBag className="h-4 w-4 shrink-0" />
          <span>To Buy ({openRequests.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView("build")}
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
            subView === "build"
              ? "bg-[#008000] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
          }`}
        >
          <Send className="h-4 w-4 shrink-0" />
          <span>Send List</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#c00c0c]/40 bg-[#c00c0c]/5 p-3 text-sm font-medium text-[#c00c0c]">
          {error}
        </div>
      )}

      {/* VIEW 1: ZERO-TYPING SEND LIST BUILDER */}
      {subView === "build" && (
        <div
          className={`grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 ${
            draftItems.length > 0 ? "pb-16 lg:pb-0" : ""
          }`}
        >
          {/* Left 7 Cols: Recipient, Slip Scan & One-Tap Items */}
          <div className="space-y-4 sm:space-y-5 lg:col-span-7">
            {/* Recipient Picker */}
            <Card>
              <CardHeader className="px-4 pb-2.5 pt-4 sm:px-6 sm:pb-3 sm:pt-6">
                <CardTitle>1. Who is going outside?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => setAssignedTo(null)}
                    className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all sm:rounded-full sm:px-4 sm:text-sm ${
                      assignedTo === null
                        ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF] shadow-sm"
                        : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                    }`}
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span className="truncate">Anyone Outside</span>
                  </button>

                  {members.map((member) => {
                    const selected = assignedTo === member.id;
                    const initial = (member.full_name || "F")
                      .charAt(0)
                      .toUpperCase();
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setAssignedTo(member.id)}
                        className={`flex min-h-[48px] items-center gap-2 rounded-xl border pl-2 pr-3 text-xs font-medium transition-all sm:rounded-full sm:pr-4 sm:text-sm ${
                          selected
                            ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF] shadow-sm"
                            : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                        }`}
                      >
                        {member.avatar_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={member.avatar_url}
                            alt={member.full_name}
                            className="h-7 w-7 shrink-0 rounded-full object-cover sm:h-8 sm:w-8"
                          />
                        ) : (
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium sm:h-8 sm:w-8 ${
                              selected
                                ? "bg-[#FFFFFF] text-[#1e96fc]"
                                : "bg-[#1e96fc] text-[#FFFFFF]"
                            }`}
                          >
                            {initial}
                          </span>
                        )}
                        <span className="truncate">
                          {(member.full_name || "Member").split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Run Title Pills */}
                <div className="grid grid-cols-3 gap-1.5 pt-1 sm:flex sm:flex-wrap sm:gap-2">
                  {RUN_TITLES.map((t) => {
                    const active = runTitle === t;
                    const isUrgent = t === "Urgent Needed";
                    const mobileLabel =
                      t === "Evening Market Run"
                        ? "Evening Run"
                        : t === "Morning Milk & Bread"
                        ? "Morning Milk"
                        : "Urgent";
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setRunTitle(t)}
                        className={`min-h-[42px] rounded-xl border px-2 py-1.5 text-center text-[11px] font-medium transition-colors sm:min-h-[46px] sm:px-3.5 sm:text-xs ${
                          active
                            ? isUrgent
                              ? "border-[#c00c0c] bg-[#c00c0c] text-[#FFFFFF]"
                              : "border-[#1e96fc] bg-[#1e96fc]/10 text-[#1e96fc]"
                            : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000]"
                        }`}
                      >
                        <span className="sm:hidden">{mobileLabel}</span>
                        <span className="hidden sm:inline">{t}</span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Snap-a-Handwritten-Slip (#008000 Accent) */}
            <Card>
              <CardContent className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                <input
                  ref={slipInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleSlipSelected(e.target.files?.[0])}
                />
                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#008000]/10 text-[#008000] sm:h-12 sm:w-12">
                      <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#000000] sm:text-base">
                        Have a paper list?
                      </p>
                      <p className="text-xs font-normal text-[#000000]">
                        Snap a photo — we read all items &amp; quantities for you
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="green"
                    size="default"
                    disabled={scanningSlip}
                    onClick={() => slipInputRef.current?.click()}
                    className="h-11 w-full rounded-xl sm:w-auto"
                  >
                    <Camera className="h-4 w-4" />
                    {scanningSlip ? "Reading Slip..." : "Scan Paper List"}
                  </Button>
                </div>

                {slipNotice && (
                  <p className="mt-3 rounded-xl border border-[#008000]/30 bg-[#008000]/5 px-3 py-2 text-xs font-medium text-[#008000]">
                    {slipNotice}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* One-Tap Item & Quantity Pills */}
            <Card>
              <CardHeader className="px-4 pb-2.5 pt-4 sm:px-6 sm:pb-3 sm:pt-6">
                <CardTitle>2. Items to add</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
                {/* Main Categories (Rounded Pill Tabs) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/60">
                    Category
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                    {MARKET_CATEGORIES.map((cat) => {
                      const mobileCat =
                        cat.category === "Vegetables & Fruits"
                          ? "Veggies"
                          : cat.category === "Home Needs"
                          ? "Home"
                          : cat.category;
                      const isActiveCat = activeCategory === cat.category;
                      return (
                        <button
                          key={cat.category}
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat.category);
                            setPendingItemName(null);
                            setCustomItemName("");
                          }}
                          className={`min-h-[40px] rounded-full border px-2.5 text-center text-xs font-medium transition-colors sm:min-h-[44px] sm:px-4 sm:text-sm ${
                            isActiveCat
                              ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF] shadow-sm"
                              : "border-[#DFE3E8] bg-[#F4F6F8] text-[#000000] hover:bg-[#FFFFFF]"
                          }`}
                        >
                          <span className="truncate sm:hidden">{mobileCat}</span>
                          <span className="hidden sm:inline">{cat.category}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Items Tray (Compact white tactile chips inside soft container) */}
                <div className="space-y-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-2.5 sm:p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-[#000000] sm:text-xs">
                      {activeCategory} items
                    </p>
                    <span className="text-[11px] font-normal text-[#000000]/65">
                      {activeCategory === "Others"
                        ? "Type the item"
                        : "Tap to pick quantity"}
                    </span>
                  </div>

                  {activeCategory === "Others" ? (
                    <form onSubmit={handleAddCustomItem} className="flex gap-2">
                      <Input
                        placeholder="Type the item"
                        value={customItemName}
                        onChange={(e) => setCustomItemName(e.target.value)}
                        aria-label="Type the item"
                        className="min-h-[44px] bg-[#FFFFFF]"
                      />
                      <Button type="submit" className="shrink-0 px-4">
                        <Plus className="h-4 w-4" />
                        Add
                      </Button>
                    </form>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
                      {[...currentCatObj.items, OTHER_SUB_ITEM].map((item) => {
                        const isOther = item === OTHER_SUB_ITEM;
                        const isPicked = pendingItemName === item;
                        const isAdded =
                          !isOther &&
                          draftItems.some((d) => d.item_name === item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              setPendingItemName(isPicked ? null : item)
                            }
                            className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg border px-2 py-1 text-center text-xs font-medium shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all sm:min-h-[40px] sm:px-3 ${
                              isPicked
                                ? "border-[#1e96fc] bg-[#1e96fc] text-[#FFFFFF] shadow-sm"
                                : isAdded
                                ? "border-[#008000]/40 bg-[#008000]/10 text-[#008000]"
                                : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#1e96fc]"
                            }`}
                          >
                            {isAdded && !isPicked ? (
                              <Check className="h-3 w-3 shrink-0 text-[#008000]" />
                            ) : (
                              <Plus
                                className={`h-3 w-3 shrink-0 ${
                                  isPicked ? "text-[#FFFFFF]" : "text-[#1e96fc]"
                                }`}
                              />
                            )}
                            <span className="truncate">{item}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {pendingItemName === OTHER_SUB_ITEM && (
                  <form
                    onSubmit={handleAddCustomItem}
                    className="flex gap-2 rounded-xl border border-[#1e96fc]/40 bg-[#1e96fc]/5 p-2.5 sm:p-3"
                  >
                    <Input
                      placeholder="Type the item"
                      value={customItemName}
                      onChange={(e) => setCustomItemName(e.target.value)}
                      aria-label="Type the item"
                      className="min-h-[44px] bg-[#FFFFFF]"
                    />
                    <Button type="submit" className="shrink-0 px-4">
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </form>
                )}

                {/* Inline Quantity Pills Bar when an Item is Tapped */}
                {pendingItemName && pendingItemName !== OTHER_SUB_ITEM && (
                  <div className="space-y-2 rounded-xl border border-[#1e96fc]/40 bg-[#1e96fc]/5 p-2.5 sm:p-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="text-[11px] font-medium text-[#1e96fc] sm:text-xs">
                        How much {pendingItemName}? Tap to add:
                      </p>
                      {(() => {
                        const match = priceBookEntries
                          .filter(
                            (e) =>
                              e.item_name.toLowerCase() ===
                              pendingItemName.trim().toLowerCase()
                          )
                          .sort(
                            (a, b) => Number(a.unit_price) - Number(b.unit_price)
                          )[0];
                        if (!match) return null;
                        return (
                          <span className="rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#008000]">
                            Best price: {formatCurrency(Number(match.unit_price))}{" "}
                            / {match.unit_label}
                            {match.store_or_note ? ` (${match.store_or_note})` : ""}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
                      {QUANTITY_PILLS.map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() =>
                            addDraftItem(pendingItemName, qty, activeCategory)
                          }
                          className="min-h-[34px] rounded-lg border border-[#DFE3E8] bg-[#FFFFFF] px-1.5 py-1 text-center text-[11px] font-medium text-[#000000] transition-colors hover:border-[#008000] hover:bg-[#008000] hover:text-[#FFFFFF] sm:min-h-[38px] sm:px-3 sm:text-xs"
                        >
                          {qty}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Optional Custom Item Fallback */}
                {activeCategory !== "Others" && pendingItemName !== OTHER_SUB_ITEM && (
                <form
                  onSubmit={handleAddCustomItem}
                  className="grid grid-cols-12 gap-2 border-t border-dashed border-[#919EAB]/25 pt-4"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <Input
                      placeholder="Other item (optional)"
                      value={customItemName}
                      onChange={(e) => setCustomItemName(e.target.value)}
                    />
                  </div>
                  <div className="col-span-7 sm:col-span-3">
                    <Input
                      placeholder="Qty (e.g. 500g)"
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value)}
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <Button type="submit" variant="outline" className="w-full">
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right 5 Cols: Draft List Ready to Send */}
          <div className="lg:col-span-5">
            <Card className="sticky top-24">
              <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
                <CardTitle>
                  Ready to Send ({draftItems.length}{" "}
                  {draftItems.length === 1 ? "item" : "items"})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
                {draftItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] py-8 text-center">
                    <p className="px-4 text-sm font-medium text-[#000000]">
                      Tap items above or scan a paper list to add them here
                    </p>
                  </div>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {draftItems.map((it) => (
                      <div
                        key={it.localId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#000000]">
                            {it.item_name}{" "}
                            <span className="ml-1 rounded-full bg-[#FFFFFF] px-2 py-0.5 text-xs font-medium text-[#1e96fc] border border-[#DFE3E8]">
                              {it.quantity_label}
                            </span>
                          </p>
                          <p className="text-xs font-normal text-[#000000]">
                            {it.category}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${it.item_name}`}
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((d) => d.localId !== it.localId)
                            )
                          }
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#c00c0c] hover:bg-[#c00c0c]/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <Button
                  type="button"
                  variant="default"
                  size="lg"
                  className="w-full"
                  disabled={sending || draftItems.length === 0}
                  onClick={handleSendMarketList}
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Sending to Family..." : "Send Bring Home List"}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Mobile Sticky Quick-Send Floating Pill */}
          {draftItems.length > 0 && (
            <div className="fixed bottom-[76px] left-4 right-4 z-30 lg:hidden">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#1e96fc]/30 bg-[#FFFFFF]/95 px-4 py-2.5 shadow-xl backdrop-blur-md">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#000000]">
                    {draftItems.length}{" "}
                    {draftItems.length === 1 ? "item" : "items"} ready
                  </p>
                  <p className="truncate text-[11px] font-normal text-[#000000]">
                    {assignedTo
                      ? `For ${(
                          members.find((m) => m.id === assignedTo)?.full_name ||
                          "Family"
                        ).split(" ")[0]}`
                      : "For anyone outside"}
                  </p>
                </div>
                <Button
                  type="button"
                  size="default"
                  disabled={sending}
                  onClick={handleSendMarketList}
                  className="h-11 shrink-0 rounded-xl px-4 text-xs font-medium"
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Sending..." : "Send List"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SHOPPER CHECKLIST & ACTIVE BOARD */}
      {subView === "board" && (
        <div className="space-y-6">
          {openRequests.length === 0 ? (
            <Card className="border-dashed border-[#DFE3E8]">
              <CardContent className="space-y-4 py-10 text-center">
                <ShoppingBag className="mx-auto h-8 w-8 text-[#1e96fc]" />
                <div>
                  <p className="text-base font-medium text-[#000000]">
                    Nothing needed from the market right now
                  </p>
                  <p className="mt-1 text-sm font-normal text-[#000000]">
                    Need milk, groceries, or medicines? Tap below to send a quick
                    list to your family without typing.
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setSubView("build")}
                >
                  <Plus className="h-5 w-5" />
                  Send List
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {openRequests.map((req) => {
                const items = req.market_request_items || [];
                const boughtCount = items.filter((i) => i.is_bought).length;
                const senderName =
                  req.created_by === profile.id
                    ? "You"
                    : memberMap.get(req.created_by)?.full_name || "Family";
                const assigneeName = req.assigned_to
                  ? req.assigned_to === profile.id
                    ? "You"
                    : memberMap.get(req.assigned_to)?.full_name || "Member"
                  : "Anyone at Market";
                const isUrgent = req.title.toLowerCase().includes("urgent");

                // Group items by category
                const grouped = new Map<string, MarketRequestItem[]>();
                for (const it of items) {
                  const list = grouped.get(it.category) || [];
                  list.push(it);
                  grouped.set(it.category, list);
                }

                const boughtPct =
                  items.length > 0 ? Math.round((boughtCount / items.length) * 100) : 0;

                return (
                  <Card key={req.id}>
                    <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                req.status === "in_progress"
                                  ? "bg-[#008000]/10 text-[#008000]"
                                  : "bg-[#1e96fc]/10 text-[#1e96fc]"
                              }`}
                            >
                              {req.status === "in_progress"
                                ? "Shopping Now"
                                : "Open"}
                            </span>
                            {isUrgent && (
                              <span className="rounded-full bg-[#c00c0c] px-2.5 py-0.5 text-xs font-medium text-[#FFFFFF]">
                                Urgent
                              </span>
                            )}
                          </div>
                          <CardTitle className="mt-2 text-base sm:text-lg">
                            {req.title}
                          </CardTitle>
                          <p className="text-xs font-normal text-[#000000]">
                            From {senderName} → {assigneeName} • {boughtCount}/
                            {items.length} picked up
                          </p>
                        </div>

                        {req.created_by === profile.id && (
                          <button
                            type="button"
                            aria-label="Delete market request"
                            onClick={() => handleDeleteRequest(req.id)}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#c00c0c] hover:bg-[#c00c0c]/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {items.length > 0 && (
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F6F8]">
                          <div
                            className="h-full rounded-full bg-[#008000] transition-all duration-300"
                            style={{ width: `${boughtPct}%` }}
                          />
                        </div>
                      )}
                    </CardHeader>

                    <CardContent className="space-y-4 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
                      {Array.from(grouped.entries()).map(([cat, catItems]) => (
                        <div key={cat} className="space-y-2">
                          <p className="text-xs font-medium uppercase tracking-wider text-[#000000]">
                            {cat}
                          </p>
                          <div className="space-y-2">
                            {catItems.map((it) => (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() => handleToggleItemBought(req, it)}
                                className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                                  it.is_bought
                                    ? "border-[#008000]/30 bg-[#008000]/5"
                                    : "border-[#DFE3E8] bg-[#F8F9FA] hover:bg-[#FFFFFF]"
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                      it.is_bought
                                        ? "border-[#008000] bg-[#008000] text-[#FFFFFF]"
                                        : "border-[#D1D5DB] bg-[#FFFFFF]"
                                    }`}
                                  >
                                    {it.is_bought && (
                                      <Check className="h-4 w-4" />
                                    )}
                                  </span>
                                  <span
                                    className={`truncate text-sm font-medium text-[#000000] ${
                                      it.is_bought ? "line-through" : ""
                                    }`}
                                  >
                                    {it.item_name}
                                  </span>
                                </div>

                                <span className="shrink-0 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] px-2.5 py-0.5 text-xs font-medium text-[#000000]">
                                  {it.quantity_label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}

                      <div className="border-t border-dashed border-[#919EAB]/25 pt-3">
                        <Button
                          type="button"
                          variant="green"
                          size="lg"
                          className="w-full"
                          onClick={() => setCheckoutRequest(req)}
                        >
                          <Check className="h-5 w-5" />
                          Done! Save Spend
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Completed Market Runs */}
          {completedRequests.length > 0 && (
            <div className="space-y-3 pt-2">
              <h3 className="text-base font-medium text-[#000000]">
                Recently Bought
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {completedRequests.slice(0, 6).map((req) => (
                  <Card key={req.id}>
                    <CardContent className="flex items-center justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
                      <div>
                        <p className="text-sm font-medium text-[#000000]">
                          {req.title}
                        </p>
                        <p className="text-xs font-normal text-[#000000]">
                          {(req.market_request_items || []).length} items •{" "}
                          {formatShortDate(req.completed_at || req.created_at)}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#008000]/10 px-3 py-1 text-xs font-medium text-[#008000]">
                        Bought{" "}
                        {req.total_spent
                          ? formatCurrency(Number(req.total_spent))
                          : ""}
                      </span>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Smart Price Book Memory */}
      <PriceMemoryCard entries={priceBookEntries} />

      <MarketCheckoutModal
        request={checkoutRequest}
        profile={profile}
        household={household}
        jars={jars}
        onClose={() => setCheckoutRequest(null)}
        onCompleted={onRefresh}
      />
    </div>
  );
}
