"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Send, ShoppingBag, X } from "lucide-react";
import type {
  BudgetJar,
  Household,
  MarketRequest,
  MarketRequestItem,
  PriceBookEntry,
  Profile,
} from "@/types/database";
import { createRecordId } from "@/lib/add-spend-helpers";
import {
  buildItemHistory,
  describeList,
  loadDraft,
  sameItem,
  storeDraft,
  toMarketCategory,
  type ListDraft,
  type NewItem,
} from "@/lib/market-list";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { ListBuilder } from "@/components/market/list-builder";
import { OpenListCard } from "@/components/market/open-list-card";
import { PastLists } from "@/components/market/past-lists";
import { MarketCheckoutModal } from "@/components/market-checkout-modal";
import { PriceMemoryCard } from "@/components/price-memory-card";
import { EmptyState } from "@/components/ui/empty-state";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";

interface MarketTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  /** Newest first */
  marketRequests: MarketRequest[];
  priceBookEntries?: PriceBookEntry[];
  onDeleteList: (request: MarketRequest) => void;
  onRefresh: () => Promise<void>;
}

export function MarketTab({
  profile,
  household,
  members,
  jars,
  marketRequests,
  priceBookEntries = [],
  onDeleteList,
  onRefresh,
}: MarketTabProps) {
  const [view, setView] = useState<"lists" | "new">(
    marketRequests.length > 0 ? "lists" : "new"
  );
  const [draft, setDraft] = useState<ListDraft>(() =>
    loadDraft(household.id, profile.id)
  );
  // Ticks shown right away, until the saved list catches up
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  // An unfinished list is kept when the person opens another page
  useEffect(() => {
    storeDraft(household.id, profile.id, draft);
  }, [draft, household.id, profile.id]);

  const requests = useMemo(
    () =>
      marketRequests.map((r) => ({
        ...r,
        market_request_items: (r.market_request_items ?? []).map((it) =>
          it.id in ticks ? { ...it, is_bought: ticks[it.id] } : it
        ),
      })),
    [marketRequests, ticks]
  );
  const history = useMemo(
    () => buildItemHistory(marketRequests),
    [marketRequests]
  );

  // Lists meant for me first, then urgent ones, then the newest
  const rank = (r: MarketRequest) =>
    (r.assigned_to === profile.id ? 2 : 0) + (describeList(r).urgent ? 1 : 0);
  const openLists = requests
    .filter((r) => r.status !== "completed")
    .sort((a, b) => rank(b) - rank(a));
  const pastLists = requests.filter((r) => r.status === "completed");

  async function toggleItem(request: MarketRequest, item: MarketRequestItem) {
    const next = !item.is_bought;
    setTicks((prev) => ({ ...prev, [item.id]: next }));
    const supabase = createClient();
    try {
      const { error } = await supabase
        .from("market_request_items")
        .update({ is_bought: next })
        .eq("id", item.id);
      if (error) throw error;
      if (next && request.status === "open") {
        await supabase
          .from("market_requests")
          .update({ status: "in_progress" })
          .eq("id", request.id)
          .eq("status", "open");
      }
      await onRefresh();
    } catch {
      setToast({
        id: `tick-err-${item.id}-${Date.now()}`,
        message: `Could not save ${item.item_name}. Please tap it again.`,
        tone: "error",
      });
    }
    // Keep a newer tap on the same item if there was one meanwhile
    setTicks((prev) => {
      if (prev[item.id] !== next) return prev;
      const copy = { ...prev };
      delete copy[item.id];
      return copy;
    });
  }

  async function addItemToList(
    request: MarketRequest,
    newItem: NewItem
  ): Promise<boolean> {
    const alreadyThere = (request.market_request_items ?? []).some(
      (i) => !i.is_bought && sameItem(i.item_name, newItem.item_name)
    );
    if (alreadyThere) {
      setToast({
        id: `dup-${Date.now()}`,
        message: `${newItem.item_name} is already in this list.`,
      });
      return true;
    }
    try {
      const { error } = await createClient()
        .from("market_request_items")
        .insert({ ...newItem, request_id: request.id, is_bought: false });
      if (error) throw error;
    } catch {
      return false;
    }
    if (request.assigned_to !== profile.id) {
      pushFamilyAlert({
        householdId: household.id,
        kind: "market",
        onlyUserId: request.assigned_to,
        title: `${profile.full_name} added ${newItem.item_name}`,
        body: `${newItem.quantity_label} • Bring Home list`,
      });
    }
    await onRefresh();
    return true;
  }

  function sendAgain(request: MarketRequest) {
    const again = (request.market_request_items ?? []).map((it) => ({
      id: createRecordId(),
      item_name: it.item_name,
      quantity_label: it.quantity_label,
      category: toMarketCategory(it.category, it.item_name),
    }));
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        ...again.filter(
          (it) => !d.items.some((i) => sameItem(i.item_name, it.item_name))
        ),
      ],
    }));
    setNotice(null);
    setView("new");
    window.scrollTo({ top: 0 });
  }

  const tabClass = (active: boolean) =>
    `flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      active
        ? "bg-[#390099] text-[#FFFFFF] shadow-sm"
        : "text-[#000000] hover:bg-[#F8F9FA]"
    }`;

  return (
    <div
      className={`space-y-5 sm:space-y-6 ${
        // Room at the end of the page for the floating Send button
        view === "new" && draft.items.length > 0 ? "pb-16 lg:pb-0" : ""
      }`}
    >
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Bring Home</h2>
        <p className="text-sm font-normal text-[#000000]">
          Ask family members outside to bring things home
        </p>
      </div>

      <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-1.5 shadow-sm sm:max-w-md">
        <button
          type="button"
          aria-pressed={view === "lists"}
          onClick={() => setView("lists")}
          className={tabClass(view === "lists")}
        >
          <ShoppingBag className="h-4 w-4 shrink-0" />
          To Buy{openLists.length > 0 ? ` (${openLists.length})` : ""}
        </button>
        <button
          type="button"
          aria-pressed={view === "new"}
          onClick={() => setView("new")}
          className={tabClass(view === "new")}
        >
          <Send className="h-4 w-4 shrink-0" />
          New List{draft.items.length > 0 ? ` (${draft.items.length})` : ""}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#008000]/30 bg-[#008000]/5 py-1 pl-4 pr-1 text-sm font-medium text-[#000000]"
        >
          {notice}
          <button
            type="button"
            aria-label="Close message"
            onClick={() => setNotice(null)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {view === "new" ? (
        <ListBuilder
          profile={profile}
          household={household}
          members={members}
          history={history}
          priceBookEntries={priceBookEntries}
          draft={draft}
          onDraftChange={setDraft}
          onSent={async () => {
            setNotice("Your list is saved. The family can see it now.");
            setView("lists");
            window.scrollTo({ top: 0 });
            await onRefresh();
          }}
        />
      ) : (
        <div className="space-y-6">
          {openLists.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="Nothing to buy right now"
              description="Need milk, vegetables, or medicines? Make a list and tell whoever is outside."
              actionLabel="Make a list"
              onAction={() => setView("new")}
            />
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
              {openLists.map((r) => (
                <OpenListCard
                  key={r.id}
                  request={r}
                  profile={profile}
                  members={members}
                  history={history}
                  onToggleItem={toggleItem}
                  onAddItem={addItemToList}
                  onDelete={onDeleteList}
                  onDone={(list) => {
                    setNotice(null);
                    setCheckoutId(list.id);
                  }}
                />
              ))}
            </div>
          )}
          <PastLists
            requests={pastLists}
            members={members}
            profile={profile}
            onSendAgain={sendAgain}
          />
        </div>
      )}

      <PriceMemoryCard entries={priceBookEntries} />

      <MarketCheckoutModal
        request={requests.find((r) => r.id === checkoutId) ?? null}
        profile={profile}
        household={household}
        jars={jars}
        onClose={() => setCheckoutId(null)}
        onCompleted={async (message) => {
          setNotice(message);
          window.scrollTo({ top: 0 });
          await onRefresh();
        }}
      />

      <UndoToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
