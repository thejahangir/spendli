"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  Plus,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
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
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { MarketCheckoutModal } from "@/components/market-checkout-modal";
import { PriceMemoryCard } from "@/components/price-memory-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { StickyDateGroup } from "@/components/ui/sticky-date-group";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";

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
  shortLabel: string;
  icon: string;
  items: string[];
}> = [
    {
      category: "Milk & Daily",
      shortLabel: "Milk",
      icon: "milk",
      items: ["Milk", "Curd", "Bread", "Eggs", "Paneer", "Butter"],
    },
    {
      category: "Vegetables & Fruits",
      shortLabel: "Veggies",
      icon: "shopping-basket",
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
      shortLabel: "Grocery",
      icon: "utensils",
      items: ["Rice", "Atta", "Cooking Oil", "Sugar", "Tea", "Dal"],
    },
    {
      category: "Medical",
      shortLabel: "Medical",
      icon: "heart-pulse",
      items: ["Fever Tablets", "Bandages", "Cough Syrup", "Pain Balm"],
    },
    {
      category: "Home Needs",
      shortLabel: "Home",
      icon: "home",
      items: ["Dishwash", "Detergent", "Soap", "Trash Bags"],
    },
    {
      category: "Others",
      shortLabel: "Others",
      icon: "sparkles",
      items: [],
    },
  ];

const DEFAULT_ITEM_QTY: Record<string, string> = {
  Milk: "1 L",
  Curd: "500g",
  Bread: "1 Pack",
  Eggs: "1 Dozen",
  Paneer: "250g",
  Butter: "1 Pack",
  Onions: "1 kg",
  Tomatoes: "1 kg",
  Potatoes: "1 kg",
  Coriander: "1 Pack",
  "Green Chillies": "250g",
  Bananas: "1 Dozen",
  Rice: "1 kg",
  Atta: "1 kg",
  "Cooking Oil": "1 L",
  Sugar: "1 kg",
  Tea: "250g",
  Dal: "1 kg",
  "Fever Tablets": "1 Pack",
  Bandages: "1 Pack",
  "Cough Syrup": "1 Pack",
  "Pain Balm": "1 Pack",
  Dishwash: "1 Pack",
  Detergent: "1 kg",
  Soap: "2 Packs",
  "Trash Bags": "1 Pack",
};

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

  // Optimistic local state for snappy UI + rollback
  const [optimisticRequests, setOptimisticRequests] =
    useState<MarketRequest[]>(marketRequests);
  useEffect(() => {
    setOptimisticRequests(marketRequests);
  }, [marketRequests]);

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

  // Builder state (with progressive disclosure for secondary fields)
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const runTitle = "Evening Market Run";
  const [activeCategory, setActiveCategory] = useState("Milk & Daily");
  const [pendingItemName, setPendingItemName] = useState<string | null>(null);
  const [customItemName, setCustomItemName] = useState("");
  const [customQty, setCustomQty] = useState("1 Pack");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [builderMoreOpen, setBuilderMoreOpen] = useState(false);

  // Unified Search + Filter Pills for Errand Board
  const [boardSearch, setBoardSearch] = useState("");
  const [boardFilter, setBoardFilter] = useState<
    "all" | "week" | "mine" | "shared"
  >("all");
  const [boardMemberId, setBoardMemberId] = useState<string | null>(null);
  const [showAllBoardFilters, setShowAllBoardFilters] = useState(false);

  // Slip OCR state
  const slipInputRef = useRef<HTMLInputElement | null>(null);
  const [scanningSlip, setScanningSlip] = useState(false);
  const [slipNotice, setSlipNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Checkout modal state
  const [checkoutRequest, setCheckoutRequest] = useState<MarketRequest | null>(
    null
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const quickPickMarketChips = useMemo(() => {
    const counts = new Map<
      string,
      { item_name: string; quantity_label: string; category: string; count: number }
    >();
    for (const req of optimisticRequests) {
      for (const it of req.market_request_items || []) {
        const key = it.item_name.toLowerCase().trim();
        const cur = counts.get(key) || {
          item_name: it.item_name,
          quantity_label: it.quantity_label || "1 Pack",
          category: it.category || "Groceries",
          count: 0,
        };
        cur.count += 1;
        counts.set(key, cur);
      }
    }
    const top = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    if (top.length >= 3) return top;
    return [
      { item_name: "Milk", quantity_label: "1 L", category: "Milk & Daily", count: 1 },
      { item_name: "Tomatoes", quantity_label: "1 kg", category: "Vegetables & Fruits", count: 1 },
      { item_name: "Onions", quantity_label: "1 kg", category: "Vegetables & Fruits", count: 1 },
      { item_name: "Cooking Oil", quantity_label: "1 L", category: "Groceries", count: 1 },
      { item_name: "Bread", quantity_label: "1 Pack", category: "Milk & Daily", count: 1 },
    ];
  }, [optimisticRequests]);

  const todayIso = getTodayIso();
  const weekStartIso = useMemo(() => {
    const d = new Date(`${todayIso}T00:00:00`);
    const day = d.getDay();
    d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  }, [todayIso]);

  const yesterdayIso = useMemo(() => {
    const d = new Date(`${todayIso}T00:00:00`);
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  }, [todayIso]);

  const openRequests = optimisticRequests.filter(
    (r) => r.status !== "completed"
  );
  const completedRequests = optimisticRequests.filter(
    (r) => r.status === "completed"
  );

  const matchesBoardFilters = (req: MarketRequest) => {
    const q = boardSearch.trim().toLowerCase();
    const createdIso = (req.completed_at || req.created_at).slice(0, 10);
    if (boardFilter === "week" && createdIso < weekStartIso) return false;
    if (boardFilter === "mine" && req.created_by !== profile.id) return false;
    if (boardFilter === "shared" && req.assigned_to !== null) return false;
    if (
      boardMemberId &&
      req.created_by !== boardMemberId &&
      req.assigned_to !== boardMemberId
    ) {
      return false;
    }
    if (q) {
      const sender = memberMap.get(req.created_by)?.full_name || "";
      const itemsText = (req.market_request_items || [])
        .map((i) => `${i.item_name} ${i.category}`)
        .join(" ");
      const hay = `${req.title} ${sender} ${itemsText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const filteredOpenRequests = openRequests.filter(matchesBoardFilters);
  const filteredCompletedRequests = completedRequests.filter(matchesBoardFilters);

  const groupedCompletedByDay = useMemo(() => {
    const groups: Array<{
      dateIso: string;
      label: string;
      totalSpent: number;
      items: MarketRequest[];
    }> = [];
    const byDate = new Map<string, MarketRequest[]>();

    for (const req of filteredCompletedRequests.slice(0, 12)) {
      const dateIso = (req.completed_at || req.created_at).slice(0, 10);
      const list = byDate.get(dateIso) || [];
      list.push(req);
      byDate.set(dateIso, list);
    }

    for (const [dateIso, list] of byDate.entries()) {
      const label =
        dateIso === todayIso
          ? "Today"
          : dateIso === yesterdayIso
            ? "Yesterday"
            : dateIso >= weekStartIso
              ? `Earlier This Week • ${formatShortDate(dateIso)}`
              : formatShortDate(dateIso);
      const totalSpent = list.reduce(
        (s, r) => s + Number(r.total_spent || 0),
        0
      );
      groups.push({ dateIso, label, totalSpent, items: list });
    }
    return groups;
  }, [filteredCompletedRequests, todayIso, weekStartIso, yesterdayIso]);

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

  function updateOrAddDraftQty(name: string, qty: string, category: string) {
    setDraftItems((prev) => {
      const idx = prev.findLastIndex(
        (d) => d.item_name === name && d.category === category
      );
      if (idx === -1) {
        return [
          ...prev,
          {
            localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            item_name: name,
            quantity_label: qty,
            category,
          },
        ];
      }
      return prev.map((d, i) =>
        i === idx ? { ...d, quantity_label: qty } : d
      );
    });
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
        `Added ${extracted.length} item${extracted.length === 1 ? "" : "s"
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
    const prevSnapshot = optimisticRequests;

    // 1. Optimistic local update
    setOptimisticRequests((prev) =>
      prev.map((r) => {
        if (r.id !== request.id) return r;
        const nextItems = (r.market_request_items || []).map((it) =>
          it.id === item.id ? { ...it, is_bought: nextBought } : it
        );
        return {
          ...r,
          status:
            nextBought && r.status === "open" ? "in_progress" : r.status,
          market_request_items: nextItems,
        };
      })
    );

    if (nextBought) {
      setUndoToast({
        id: `toggle-${item.id}-${Date.now()}`,
        message: `Picked up ${item.item_name}`,
        tone: "success",
        onUndo: () => {
          handleToggleItemBought(request, { ...item, is_bought: true });
        },
      });
    }

    try {
      const supabase = createClient();
      const { error: itemErr } = await supabase
        .from("market_request_items")
        .update({ is_bought: nextBought })
        .eq("id", item.id);

      if (itemErr) throw itemErr;

      if (nextBought && request.status === "open") {
        await supabase
          .from("market_requests")
          .update({ status: "in_progress" })
          .eq("id", request.id);
      }

      await onRefresh();
    } catch {
      setOptimisticRequests(prevSnapshot);
      setUndoToast({
        id: `toggle-err-${item.id}`,
        message: "Could not update item - rolled back.",
        tone: "error",
      });
    }
  }

  function handleDeleteRequest(requestId: string) {
    const target = optimisticRequests.find((r) => r.id === requestId);
    if (!target) return;

    setOptimisticRequests((prev) => prev.filter((r) => r.id !== requestId));

    const timer = setTimeout(async () => {
      deleteTimersRef.current.delete(requestId);
      try {
        const supabase = createClient();
        const { error: delErr } = await supabase
          .from("market_requests")
          .delete()
          .eq("id", requestId);
        if (delErr) throw delErr;
        await onRefresh();
      } catch {
        setOptimisticRequests((prev) => [target, ...prev]);
        setUndoToast({
          id: `del-err-${requestId}`,
          message: "Could not delete errand - restored.",
          tone: "error",
        });
      }
    }, 5000);

    deleteTimersRef.current.set(requestId, timer);

    setUndoToast({
      id: `del-req-${requestId}-${Date.now()}`,
      message: `Removed "${target.title}"`,
      tone: "default",
      onUndo: () => {
        const t = deleteTimersRef.current.get(requestId);
        if (t) {
          clearTimeout(t);
          deleteTimersRef.current.delete(requestId);
        }
        setOptimisticRequests((prev) => [target, ...prev]);
      },
    });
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
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all ${subView === "board"
              ? "bg-[#390099] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
            }`}
        >
          <ShoppingBag className="h-4 w-4 shrink-0" />
          <span>To Buy ({openRequests.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView("build")}
          className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all ${subView === "build"
              ? "bg-[#9e0059] text-[#FFFFFF] shadow-sm"
              : "bg-transparent text-[#000000] hover:bg-[#F8F9FA]"
            }`}
        >
          <Send className="h-4 w-4 shrink-0" />
          <span>Send List</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
          {error}
        </div>
      )}

      {/* VIEW 1: ZERO-TYPING SEND LIST BUILDER */}
      {subView === "build" && (
        <div
          className={`grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 ${draftItems.length > 0 ? "pb-16 lg:pb-0" : ""
            }`}
        >
          {/* Left 7 Cols: Primary Items & Quick-Picks + Collapsible More Details */}
          <div className="space-y-4 sm:space-y-5 lg:col-span-7">
            {/* One-Tap Quick-Pick Chips + Categories + Items */}
            <Card>
              <CardHeader className="px-4 pb-2.5 pt-4 sm:px-6 sm:pb-3 sm:pt-6">
                <CardTitle>1. What do we need?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
                {/* Compact Quick-Pick Usuals Pills */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/60">
                    One-Tap Usuals
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickPickMarketChips.map((chip) => {
                      const alreadyAdded = draftItems.some(
                        (d) =>
                          d.item_name.toLowerCase() ===
                          chip.item_name.toLowerCase()
                      );
                      return (
                        <button
                          key={chip.item_name}
                          type="button"
                          onClick={() =>
                            addDraftItem(
                              chip.item_name,
                              chip.quantity_label,
                              chip.category
                            )
                          }
                          className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${alreadyAdded
                              ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                              : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
                            }`}
                        >
                          {alreadyAdded ? (
                            <Check className="h-3 w-3 shrink-0 text-[#FFFFFF]" />
                          ) : (
                            <Plus className="h-3 w-3 shrink-0 text-[#390099]" />
                          )}
                          <span>{chip.item_name}</span>
                          <span
                            className={`text-[10px] ${alreadyAdded
                                ? "text-[#FFFFFF]/85"
                                : "text-[#000000]/60"
                              }`}
                          >
                            {chip.quantity_label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Option A + B Combined: Connected Icon Category Tabs + 1-Tap Items & Inline Qty Switcher */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/60">
                      Pick Category &amp; Items
                    </p>
                    <span className="text-[11px] font-normal text-[#000000]/55">
                      {activeCategory === "Others"
                        ? "Type custom item"
                        : "Tap to add • Tap qty to change"}
                    </span>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF]">
                    {/* Connected 6-column Icon + Short Label Category Strip */}
                    <div
                      role="tablist"
                      aria-label="Market item categories"
                      className="grid grid-cols-6 border-b border-[#DFE3E8] bg-[#F8F9FA]"
                    >
                      {MARKET_CATEGORIES.map((cat) => {
                        const isActiveCat = activeCategory === cat.category;
                        const catDraftCount = draftItems.filter(
                          (d) => d.category === cat.category
                        ).length;
                        return (
                          <button
                            key={cat.category}
                            type="button"
                            role="tab"
                            aria-selected={isActiveCat}
                            onClick={() => {
                              setActiveCategory(cat.category);
                              setPendingItemName(null);
                              setCustomItemName("");
                            }}
                            className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-center transition-colors ${isActiveCat
                                ? "bg-[#FFFFFF] text-[#9e0059] shadow-[inset_0_-2px_0_0_#9e0059]"
                                : "text-[#000000]/70 hover:bg-[#FFFFFF]/70 hover:text-[#390099]"
                              }`}
                          >
                            {catDraftCount > 0 && (
                              <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9e0059] px-1 text-[9px] font-semibold leading-none text-[#FFFFFF]">
                                {catDraftCount}
                              </span>
                            )}
                            <CategoryIcon
                              name={cat.icon}
                              className={`h-4 w-4 shrink-0 ${isActiveCat
                                  ? "text-[#9e0059]"
                                  : "text-[#390099]/75"
                                }`}
                            />
                            <span className="max-w-full truncate text-[10px] font-medium leading-none sm:text-[11px]">
                              {cat.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Seamless Connected Items Tray */}
                    <div className="space-y-2.5 bg-[#FFFFFF] p-2.5 sm:p-3">
                      {activeCategory === "Others" ? (
                        <form onSubmit={handleAddCustomItem} className="flex gap-2">
                          <Input
                            placeholder="Type the item"
                            value={customItemName}
                            onChange={(e) => setCustomItemName(e.target.value)}
                            aria-label="Type the item"
                            className="min-h-[44px] bg-[#F8F9FA]"
                          />
                          <Button type="submit" className="shrink-0 px-4">
                            <Plus className="h-4 w-4" />
                            Add
                          </Button>
                        </form>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
                          {currentCatObj.items.map((item) => {
                            const existingDraft = [...draftItems]
                              .reverse()
                              .find(
                                (d) =>
                                  d.item_name === item &&
                                  d.category === activeCategory
                              );
                            const defaultQty =
                              DEFAULT_ITEM_QTY[item] ?? "1 Pack";
                            const activeQty =
                              existingDraft?.quantity_label || defaultQty;
                            const isQtyOpen = pendingItemName === item;

                            return (
                              <div
                                key={item}
                                className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-1.5 transition-colors ${existingDraft || isQtyOpen
                                    ? "border-[#9e0059]/45 bg-[#9e0059]/[0.06]"
                                    : "border-[#DFE3E8] bg-[#F8F9FA] hover:border-[#390099]/40 hover:bg-[#390099]/[0.04]"
                                  }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (existingDraft) {
                                      setDraftItems((prev) =>
                                        prev.filter(
                                          (d) =>
                                            !(
                                              d.item_name === item &&
                                              d.category === activeCategory
                                            )
                                        )
                                      );
                                      if (isQtyOpen) setPendingItemName(null);
                                    } else {
                                      addDraftItem(
                                        item,
                                        defaultQty,
                                        activeCategory
                                      );
                                    }
                                  }}
                                  className="flex min-h-[28px] min-w-0 flex-1 items-center gap-1.5 text-left"
                                >
                                  {existingDraft ? (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-[#9e0059]" />
                                  ) : (
                                    <Plus className="h-3.5 w-3.5 shrink-0 text-[#390099]" />
                                  )}
                                  <span
                                    className={`truncate text-xs font-medium ${existingDraft
                                        ? "text-[#9e0059]"
                                        : "text-[#000000]"
                                      }`}
                                  >
                                    {item}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  aria-label={`Change quantity for ${item}`}
                                  onClick={() =>
                                    setPendingItemName(isQtyOpen ? null : item)
                                  }
                                  className={`inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${isQtyOpen
                                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                                      : existingDraft
                                        ? "border-[#9e0059]/40 bg-[#FFFFFF] text-[#9e0059] hover:border-[#9e0059]"
                                        : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000]/70 hover:border-[#390099] hover:text-[#390099]"
                                    }`}
                                >
                                  <span>{activeQty}</span>
                                  <ChevronDown
                                    className={`h-2.5 w-2.5 transition-transform ${isQtyOpen ? "rotate-180" : ""
                                      }`}
                                  />
                                </button>
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() =>
                              setPendingItemName(
                                pendingItemName === OTHER_SUB_ITEM
                                  ? null
                                  : OTHER_SUB_ITEM
                              )
                            }
                            className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border border-dashed px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${pendingItemName === OTHER_SUB_ITEM
                                ? "border-[#9e0059] bg-[#9e0059]/[0.06] text-[#9e0059]"
                                : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000]/75 hover:border-[#390099]/50 hover:text-[#390099]"
                              }`}
                          >
                            <Plus className="h-3.5 w-3.5 shrink-0 text-[#390099]" />
                            <span className="truncate">Other item</span>
                          </button>
                        </div>
                      )}

                      {pendingItemName === OTHER_SUB_ITEM &&
                        activeCategory !== "Others" && (
                          <form
                            onSubmit={handleAddCustomItem}
                            className="flex gap-2 border-t border-[#DFE3E8] pt-2.5"
                          >
                            <Input
                              placeholder={`Add custom ${activeCategory.toLowerCase()} item`}
                              value={customItemName}
                              onChange={(e) => setCustomItemName(e.target.value)}
                              aria-label="Type the item"
                              className="min-h-[44px] bg-[#F8F9FA]"
                            />
                            <Button type="submit" className="shrink-0 px-4">
                              <Plus className="h-4 w-4" />
                              Add
                            </Button>
                          </form>
                        )}

                      {/* Compact Inline Quantity Switcher inside the same connected card */}
                      {pendingItemName &&
                        pendingItemName !== OTHER_SUB_ITEM &&
                        activeCategory !== "Others" && (
                          <div className="space-y-2 border-t border-[#DFE3E8] pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <p className="text-[11px] font-medium text-[#390099] sm:text-xs">
                                Select quantity for {pendingItemName}:
                              </p>
                              {(() => {
                                const match = priceBookEntries
                                  .filter(
                                    (e) =>
                                      e.item_name.toLowerCase() ===
                                      pendingItemName.trim().toLowerCase()
                                  )
                                  .sort(
                                    (a, b) =>
                                      Number(a.unit_price) -
                                      Number(b.unit_price)
                                  )[0];
                                if (!match) return null;
                                return (
                                  <span className="rounded-full bg-[#9e0059]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#9e0059]">
                                    Best price:{" "}
                                    {formatCurrency(Number(match.unit_price))} /{" "}
                                    {match.unit_label}
                                    {match.store_or_note
                                      ? ` (${match.store_or_note})`
                                      : ""}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap">
                              {QUANTITY_PILLS.map((qty) => {
                                const currentSelected =
                                  [...draftItems]
                                    .reverse()
                                    .find(
                                      (d) =>
                                        d.item_name === pendingItemName &&
                                        d.category === activeCategory
                                    )?.quantity_label === qty;
                                return (
                                  <button
                                    key={qty}
                                    type="button"
                                    onClick={() =>
                                      updateOrAddDraftQty(
                                        pendingItemName,
                                        qty,
                                        activeCategory
                                      )
                                    }
                                    className={`min-h-[28px] rounded-lg border px-1.5 py-0.5 text-center text-[11px] font-medium transition-colors sm:min-h-[30px] sm:px-2.5 sm:text-xs ${currentSelected
                                        ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                                        : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:bg-[#9e0059] hover:text-[#FFFFFF]"
                                      }`}
                                  >
                                    {qty}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                </div>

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
                      <Button type="submit" variant="outline" className="w-full min-h-[44px]">
                        <Plus className="h-4 w-4" />
                        Add
                      </Button>
                    </div>
                  </form>
                )}

                {/* Progressive Disclosure: Secondary Errand Options (Recipient + Paper List OCR) */}
                <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA]">
                  <button
                    type="button"
                    aria-expanded={builderMoreOpen}
                    onClick={() => setBuilderMoreOpen((prev) => !prev)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[#FFFFFF]/60"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-[#000000]">
                      <SlidersHorizontal className="h-4 w-4 text-[#1e96fc]" />
                      More details (Assign member / Scan paper list)
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${builderMoreOpen ? "rotate-180" : ""
                        }`}
                    />
                  </button>

                  <div
                    className={`grid transition-all duration-200 ease-out ${builderMoreOpen
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0"
                      }`}
                  >
                    <div className="overflow-hidden">
                      <div className="space-y-4 border-t border-dashed border-[#DFE3E8] px-4 pb-4 pt-3.5">
                        {/* Recipient Picker */}
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-[#000000]">
                            Who is going outside?
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                            <button
                              type="button"
                              onClick={() => setAssignedTo(null)}
                              className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all ${assignedTo === null
                                  ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                  : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                                }`}
                            >
                              <Users className="h-4 w-4 shrink-0" />
                              <span className="truncate">Anyone Outside</span>
                            </button>

                            {members.map((member, idx) => {
                              const selected = assignedTo === member.id;
                              return (
                                <button
                                  key={member.id}
                                  type="button"
                                  onClick={() => setAssignedTo(member.id)}
                                  className={`flex h-9 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-xs font-medium transition-all ${selected
                                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                      : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                                    }`}
                                >
                                  <MemberAvatar
                                    member={member}
                                    colorIndex={idx}
                                    size="sm"
                                  />
                                  <span className="truncate">
                                    {(member.full_name || "Member").split(" ")[0]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Snap-a-Handwritten-Slip */}
                        <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-3">
                          <input
                            ref={slipInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => handleSlipSelected(e.target.files?.[0])}
                          />
                          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008000]/10 text-[#008000]">
                                <Sparkles className="h-5 w-5" />
                              </div>
                              <div>
                                <p className="text-xs font-medium text-[#000000] sm:text-sm">
                                  Have a paper list?
                                </p>
                                <p className="text-[11px] font-normal text-[#000000]/75">
                                  Take a photo — Spendli reads items &amp; quantities
                                </p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="green"
                              size="sm"
                              disabled={scanningSlip}
                              onClick={() => slipInputRef.current?.click()}
                              className="min-h-[44px] w-full rounded-xl sm:w-auto"
                            >
                              <Camera className="h-4 w-4" />
                              {scanningSlip ? "Reading Slip..." : "Scan Paper List"}
                            </Button>
                          </div>
                          {slipNotice && (
                            <p className="mt-2.5 rounded-xl border border-[#008000]/30 bg-[#008000]/5 px-3 py-2 text-xs font-medium text-[#008000]">
                              {slipNotice}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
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
                    {draftItems.map((it) => {
                      const isEditingQty = editingDraftId === it.localId;
                      return (
                        <div
                          key={it.localId}
                          className="space-y-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-[#000000]">
                                <span className="truncate">{it.item_name}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingDraftId(
                                      isEditingQty ? null : it.localId
                                    )
                                  }
                                  className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${isEditingQty
                                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                                      : "border-[#DFE3E8] bg-[#FFFFFF] text-[#390099] hover:border-[#9e0059]"
                                    }`}
                                >
                                  <span>{it.quantity_label}</span>
                                  <ChevronDown
                                    className={`h-3 w-3 transition-transform ${isEditingQty ? "rotate-180" : ""
                                      }`}
                                  />
                                </button>
                              </p>
                              <p className="text-xs font-normal text-[#000000]/65">
                                {it.category}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove ${it.item_name}`}
                              onClick={() => {
                                setDraftItems((prev) =>
                                  prev.filter((d) => d.localId !== it.localId)
                                );
                                if (isEditingQty) setEditingDraftId(null);
                              }}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#ff0054] hover:bg-[#ff0054]/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          {isEditingQty && (
                            <div className="grid grid-cols-4 gap-1 border-t border-[#DFE3E8] pt-2">
                              {QUANTITY_PILLS.map((qty) => (
                                <button
                                  key={qty}
                                  type="button"
                                  onClick={() => {
                                    setDraftItems((prev) =>
                                      prev.map((d) =>
                                        d.localId === it.localId
                                          ? { ...d, quantity_label: qty }
                                          : d
                                      )
                                    );
                                    setEditingDraftId(null);
                                  }}
                                  className={`min-h-[26px] rounded-lg border px-1 py-0.5 text-center text-[11px] font-medium transition-colors ${it.quantity_label === qty
                                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                                      : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                                    }`}
                                >
                                  {qty}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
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
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#390099]/30 bg-[#FFFFFF]/95 px-4 py-2.5 shadow-xl backdrop-blur-md">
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
          {/* Unified Search Input & Scrollable Filter Pills for Errands */}
          {(openRequests.length > 0 || completedRequests.length > 0) && (
            <div className="space-y-2.5 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-3.5 shadow-sm">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#000000]/50" />
                <Input
                  placeholder="Search errand, item, category, or family member..."
                  value={boardSearch}
                  onChange={(e) => setBoardSearch(e.target.value)}
                  className="min-h-[44px] pl-10 pr-10 text-sm"
                />
                {boardSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setBoardSearch("")}
                    className="absolute right-1 top-0.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#000000]/60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Primary Pills + Expandable "+N more" Drawer (Zero Hidden Scroll) */}
              {(() => {
                const secondaryCount = 1 + (members.length > 1 ? members.length : 0);
                const activeSecondaryLabel = boardMemberId
                  ? boardMemberId === profile.id
                    ? "Me"
                    : (memberMap.get(boardMemberId)?.full_name || "Member").split(" ")[0]
                  : boardFilter === "shared"
                    ? "Shared"
                    : null;

                return (
                  <div className="space-y-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: "all", label: "All" },
                        { id: "week", label: "This Week" },
                        { id: "mine", label: "My Entries" },
                      ].map((chip) => {
                        const active = boardFilter === chip.id && !boardMemberId;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => {
                              setBoardFilter(
                                chip.id as "all" | "week" | "mine" | "shared"
                              );
                              setBoardMemberId(null);
                            }}
                            className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${active
                                ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:bg-[#FFFFFF]"
                              }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        aria-expanded={showAllBoardFilters}
                        onClick={() => setShowAllBoardFilters((prev) => !prev)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition-colors ${!showAllBoardFilters && activeSecondaryLabel
                            ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                            : "border-[#9e0059]/30 bg-[#9e0059]/10 text-[#9e0059] hover:bg-[#9e0059]/15"
                          }`}
                      >
                        <span>
                          {showAllBoardFilters
                            ? "Less"
                            : activeSecondaryLabel
                              ? secondaryCount > 1
                                ? `${activeSecondaryLabel} • +${secondaryCount - 1}`
                                : activeSecondaryLabel
                              : `+${secondaryCount} more`}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-200 ${showAllBoardFilters ? "rotate-180" : ""
                            }`}
                        />
                      </button>
                    </div>

                    <div
                      className={`grid transition-all duration-200 ease-out ${showAllBoardFilters
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                        }`}
                    >
                      <div className="overflow-hidden">
                        <div className="flex flex-wrap items-center gap-1.5 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setBoardFilter("shared");
                              setBoardMemberId(null);
                            }}
                            className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${boardFilter === "shared" && !boardMemberId
                                ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:bg-[#FFFFFF]"
                              }`}
                          >
                            Shared
                          </button>

                          {members.length > 1 &&
                            members.map((m, idx) => {
                              const selected = boardMemberId === m.id;
                              const shortName =
                                m.id === profile.id
                                  ? "Me"
                                  : (m.full_name || "Member").split(" ")[0];
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setBoardMemberId((prev) =>
                                      prev === m.id ? null : m.id
                                    );
                                    setBoardFilter("all");
                                  }}
                                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 text-xs font-medium transition-colors ${selected
                                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                                      : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                                    }`}
                                >
                                  <MemberAvatar
                                    member={m}
                                    colorIndex={idx}
                                    size="xs"
                                    isCurrentUser={false}
                                  />
                                  <span>{shortName}</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {openRequests.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="Nothing needed from the market right now"
              description="Need milk, groceries, or medicines? Add a quick household errand and notify anyone outside."
              actionLabel="Add a household errand"
              onAction={() => setSubView("build")}
            />
          ) : filteredOpenRequests.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No errands match your filters"
              description="Try clearing your search or choosing All to see active lists."
              actionLabel="Reset filters"
              onAction={() => {
                setBoardSearch("");
                setBoardFilter("all");
                setBoardMemberId(null);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredOpenRequests.map((req) => {
                const items = req.market_request_items || [];
                const boughtCount = items.filter((i) => i.is_bought).length;
                const sender = memberMap.get(req.created_by);
                const senderIndex = members.findIndex(
                  (m) => m.id === req.created_by
                );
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
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${req.status === "in_progress"
                                  ? "bg-[#9e0059]/10 text-[#9e0059]"
                                  : "bg-[#390099]/10 text-[#390099]"
                                }`}
                            >
                              {req.status === "in_progress"
                                ? "Shopping Now"
                                : "Open"}
                            </span>
                            {isUrgent && (
                              <span className="rounded-full bg-[#ff0054] px-2.5 py-0.5 text-xs font-medium text-[#FFFFFF]">
                                Urgent
                              </span>
                            )}
                          </div>
                          <CardTitle className="mt-2 text-base sm:text-lg">
                            {req.title}
                          </CardTitle>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-normal text-[#000000]">
                            <MemberAvatar
                              member={sender}
                              colorIndex={
                                senderIndex >= 0 ? senderIndex : undefined
                              }
                              size="xs"
                              showName
                              isCurrentUser={req.created_by === profile.id}
                            />
                            <span>
                              → {assigneeName} •{" "}
                              <span className="tabular-nums">
                                {boughtCount}/{items.length}
                              </span>{" "}
                              picked up
                            </span>
                          </div>
                        </div>

                        {req.created_by === profile.id && (
                          <button
                            type="button"
                            aria-label="Delete market request"
                            onClick={() => handleDeleteRequest(req.id)}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#ff0054] hover:bg-[#ff0054]/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {items.length > 0 && (
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F4F6F8]">
                          <div
                            className="h-full rounded-full bg-[#9e0059] transition-all duration-300"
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
                                className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${it.is_bought
                                    ? "border-[#9e0059]/30 bg-[#9e0059]/5"
                                    : "border-[#DFE3E8] bg-[#F8F9FA] hover:bg-[#FFFFFF]"
                                  }`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${it.is_bought
                                        ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                                        : "border-[#D1D5DB] bg-[#FFFFFF]"
                                      }`}
                                  >
                                    {it.is_bought && (
                                      <Check className="h-4 w-4" />
                                    )}
                                  </span>
                                  <span
                                    className={`truncate text-sm font-medium text-[#000000] ${it.is_bought ? "line-through" : ""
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

          {/* Completed Market Runs Grouped Under Sticky Date Headers */}
          {filteredCompletedRequests.length > 0 && (
            <div className="space-y-4 pt-2">
              <h3 className="text-base font-medium text-[#000000]">
                Recently Bought
              </h3>
              <div className="max-h-[460px] space-y-4 overflow-y-auto pr-1">
                {groupedCompletedByDay.map((group) => (
                  <StickyDateGroup
                    key={group.dateIso}
                    label={group.label}
                    totalAmount={group.totalSpent}
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {group.items.map((req) => {
                        const sender = memberMap.get(req.created_by);
                        return (
                          <Card key={req.id}>
                            <CardContent className="flex items-center justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#000000]">
                                  {req.title}
                                </p>
                                <div className="mt-1 flex items-center gap-2 text-xs font-normal text-[#000000]">
                                  <MemberAvatar
                                    member={sender}
                                    size="xs"
                                    showName
                                    isCurrentUser={
                                      req.created_by === profile.id
                                    }
                                  />
                                  <span>
                                    • {(req.market_request_items || []).length}{" "}
                                    items
                                  </span>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#9e0059]/10 px-3 py-1 text-xs font-medium tabular-nums text-[#9e0059]">
                                Bought{" "}
                                {req.total_spent
                                  ? formatCurrency(Number(req.total_spent))
                                  : ""}
                              </span>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </StickyDateGroup>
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

      <UndoToast toast={undoToast} onDismiss={() => setUndoToast(null)} />
    </div>
  );
}
