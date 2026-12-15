"use client";

import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  Plus,
  Send,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { Household, PriceBookEntry, Profile } from "@/types/database";
import { createRecordId } from "@/lib/add-spend-helpers";
import {
  buildListTitle,
  createDraft,
  getUsualItems,
  sameItem,
  summarizeItems,
  toMarketCategory,
  type HistoryItem,
  type ListDraft,
  type NewItem,
} from "@/lib/market-list";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { ItemEntryBox } from "@/components/market/item-entry-box";
import { ItemPicker } from "@/components/market/item-picker";
import { QuantityPicker } from "@/components/market/quantity-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Collapse } from "@/components/ui/collapse";

interface ListBuilderProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  history: HistoryItem[];
  priceBookEntries: PriceBookEntry[];
  draft: ListDraft;
  onDraftChange: (update: (draft: ListDraft) => ListDraft) => void;
  onSent: () => Promise<void>;
}

function PersonPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors ${
        active
          ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
          : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
      }`}
    >
      {children}
    </button>
  );
}

const countLabel = (count: number) =>
  `${count} ${count === 1 ? "item" : "items"}`;

export function ListBuilder({
  profile,
  household,
  members,
  history,
  priceBookEntries,
  draft,
  onDraftChange,
  onSent,
}: ListBuilderProps) {
  const [openQtyId, setOpenQtyId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const usuals = useMemo(() => getUsualItems(history), [history]);
  const { items, urgent, note } = draft;
  const goingPerson = members.find((m) => m.id === draft.assignedTo) ?? null;
  const goingIsMe = goingPerson?.id === profile.id;
  const goingName = goingPerson?.full_name.split(" ")[0] ?? "Anyone";
  const inList = (name: string) =>
    items.find((i) => sameItem(i.item_name, name));

  /** Adds new items. One that is already in the list is never added twice. */
  function addItems(newItems: NewItem[]) {
    setError(null);
    onDraftChange((d) => {
      const next = [...d.items];
      for (const it of newItems) {
        if (!next.some((i) => sameItem(i.item_name, it.item_name))) {
          next.push({ ...it, id: createRecordId() });
        }
      }
      return { ...d, items: next };
    });
  }

  function removeItem(id: string) {
    onDraftChange((d) => ({
      ...d,
      items: d.items.filter((i) => i.id !== id),
    }));
  }

  function toggleItem(it: NewItem) {
    const existing = inList(it.item_name);
    if (existing) removeItem(existing.id);
    else addItems([it]);
  }

  function setQuantity(id: string, quantity: string) {
    onDraftChange((d) => ({
      ...d,
      items: d.items.map((i) =>
        i.id === id ? { ...i, quantity_label: quantity } : i
      ),
    }));
  }

  function addTyped(it: NewItem) {
    setNotice(
      inList(it.item_name) ? `${it.item_name} is already in your list.` : null
    );
    addItems([it]);
    return true;
  }

  async function readPaperList(file: File | undefined) {
    if (!file) return;
    setError(null);
    setNotice(null);
    setScanning(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/parse-shopping-slip", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Not read");
      const data = (await res.json()) as {
        items?: NewItem[];
        message?: string;
      };
      const found = (data.items ?? []).map((it) => ({
        item_name: it.item_name,
        quantity_label: it.quantity_label || "1 Pack",
        category: toMarketCategory(it.category, it.item_name),
      }));
      if (found.length === 0) {
        setError("We found no items in this photo. Please add them yourself.");
        return;
      }
      addItems(found);
      setNotice(
        data.message ||
          `Found ${countLabel(found.length)}. Please check the list before you send it.`
      );
    } catch {
      setError("We could not read this photo. Try again, or add items yourself.");
    } finally {
      setScanning(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  async function removeUnfinishedList() {
    try {
      await createClient()
        .from("market_requests")
        .delete()
        .eq("id", draft.requestId);
    } catch {
      // Sending again reuses the same list, so nothing is doubled
    }
  }

  async function sendList() {
    if (sending || items.length === 0) return;
    setError(null);
    setSending(true);
    const supabase = createClient();
    try {
      const { error: listError } = await supabase
        .from("market_requests")
        .upsert(
          {
            id: draft.requestId,
            household_id: household.id,
            created_by: profile.id,
            assigned_to: goingPerson?.id ?? null,
            title: buildListTitle(items, urgent, note),
            status: "open",
            payment_method: "bank",
          },
          { onConflict: "id" }
        );
      if (listError) throw listError;

      const { error: itemsError } = await supabase
        .from("market_request_items")
        .upsert(
          items.map((it) => ({
            id: it.id,
            request_id: draft.requestId,
            item_name: it.item_name,
            quantity_label: it.quantity_label,
            category: it.category,
            is_bought: false,
          })),
          { onConflict: "id" }
        );
      if (itemsError) throw itemsError;
    } catch {
      // Do not leave an empty list behind for the family
      await removeUnfinishedList();
      setError(
        "Could not send. Your list is safe here. Check your internet and tap Send again."
      );
      setSending(false);
      return;
    }

    if (!goingIsMe) {
      pushFamilyAlert({
        householdId: household.id,
        kind: "market",
        onlyUserId: goingPerson?.id,
        title: `${urgent ? "Urgent: " : ""}${profile.full_name} asked to bring home`,
        body: `${summarizeItems(items, 3)}${
          note.trim() ? ` • ${note.trim()}` : ""
        }`,
      });
    }
    setSending(false);
    onDraftChange(() => createDraft());
    await onSent();
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-7">
        <Card>
          <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
            <CardTitle>Who is going?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 px-4 pb-4 sm:px-6 sm:pb-6">
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              <PersonPill
                active={!goingPerson}
                onClick={() =>
                  onDraftChange((d) => ({ ...d, assignedTo: null }))
                }
              >
                <Users className="h-4 w-4" />
                Anyone
              </PersonPill>
              {members.map((member, index) => (
                <PersonPill
                  key={member.id}
                  active={goingPerson?.id === member.id}
                  onClick={() =>
                    onDraftChange((d) => ({ ...d, assignedTo: member.id }))
                  }
                >
                  <MemberAvatar member={member} colorIndex={index} size="xs" />
                  {member.id === profile.id
                    ? "Me"
                    : member.full_name.split(" ")[0]}
                </PersonPill>
              ))}
            </div>
            <p className="text-xs text-[#000000]/75">
              {!goingPerson
                ? "Everyone in the family will get an alert."
                : goingIsMe
                  ? "No alert will be sent. The family can still see the list."
                  : `Only ${goingName} will get an alert.`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
            <CardTitle>What do we need?</CardTitle>
            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => readPaperList(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={scanning}
              onClick={() => photoRef.current?.click()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[#390099]/40 bg-[#F8F9FA] px-3.5 text-xs font-medium text-[#390099] transition-colors hover:border-[#390099] disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              {scanning ? "Reading..." : "Scan paper list"}
            </button>
          </CardHeader>
          <CardContent className="space-y-5 px-4 pb-4 sm:px-6 sm:pb-6">
            <ItemEntryBox
              history={history}
              label="Type an item"
              placeholder="Type an item, e.g. Besan 500g"
              onAdd={addTyped}
            />
            {notice && (
              <p
                role="status"
                className="rounded-xl border border-[#008000]/30 bg-[#008000]/5 px-3 py-2 text-xs font-medium text-[#008000]"
              >
                {notice}
              </p>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium text-[#000000]">
                Things you often need
              </p>
              <div className="flex flex-wrap gap-2">
                {usuals.map((usual) => {
                  const added = Boolean(inList(usual.item_name));
                  return (
                    <button
                      key={usual.item_name}
                      type="button"
                      aria-pressed={added}
                      onClick={() => toggleItem(usual)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                        added
                          ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                          : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                      }`}
                    >
                      {added ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-[#390099]" />
                      )}
                      {usual.item_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-[#000000]">
                Choose items by type
              </p>
              <ItemPicker
                items={items}
                history={history}
                priceBookEntries={priceBookEntries}
                onToggle={toggleItem}
                onQuantityChange={setQuantity}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-5">
        <Card>
          <CardHeader className="flex-row items-baseline justify-between gap-3 space-y-0 px-4 pb-2.5 pt-4 sm:px-6 sm:pt-6">
            <CardTitle>
              Your list{items.length > 0 ? ` (${items.length})` : ""}
            </CardTitle>
            {items.length > 0 && (
              <p className="text-xs text-[#000000]/75">
                Tap a quantity to change it
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-3 px-4 pb-4 sm:px-6 sm:pb-6">
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] px-4 py-4 text-center text-sm text-[#000000]">
                Items you add will show here
              </p>
            ) : (
              <div className="flow-root">
                <ul className="-mb-2 flex flex-wrap gap-x-2 lg:max-h-[44vh] lg:overflow-y-auto">
                  {items.map((it) => {
                    const qtyOpen = openQtyId === it.id;
                    return (
                      <Fragment key={it.id}>
                        <li
                          className={`mb-2 inline-flex min-h-[40px] max-w-full items-stretch overflow-hidden rounded-full border bg-[#F8F9FA] text-[13px] font-medium text-[#000000] ${
                            qtyOpen ? "border-[#390099]" : "border-[#DFE3E8]"
                          }`}
                        >
                          <button
                            type="button"
                            aria-expanded={qtyOpen}
                            aria-label={`Change quantity for ${it.item_name}: ${it.quantity_label}`}
                            onClick={() => setOpenQtyId(qtyOpen ? null : it.id)}
                            className="inline-flex min-w-0 items-center gap-1.5 pl-3.5 pr-1.5"
                          >
                            <span className="truncate">{it.item_name}</span>
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-[#390099]">
                              {it.quantity_label}
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${
                                  qtyOpen ? "rotate-180" : ""
                                }`}
                              />
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${it.item_name}`}
                            onClick={() => removeItem(it.id)}
                            className="inline-flex w-9 shrink-0 items-center justify-center border-l border-[#DFE3E8] text-[#000000]/60 transition-colors hover:bg-[#FFFFFF] hover:text-[#000000]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                        {/* Opens right under the item it belongs to */}
                        <Collapse as="li" open={qtyOpen} className="w-full">
                          <div className="mb-2 space-y-2 rounded-xl border border-[#390099]/30 bg-[#390099]/5 p-3">
                            <p className="text-xs font-medium text-[#000000]">
                              How much {it.item_name}?
                            </p>
                            <QuantityPicker
                              itemName={it.item_name}
                              category={it.category}
                              value={it.quantity_label}
                              priceBookEntries={priceBookEntries}
                              onChange={(q) => setQuantity(it.id, q)}
                            />
                          </div>
                        </Collapse>
                      </Fragment>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex gap-2">
              <Input
                value={note}
                onChange={(e) =>
                  onDraftChange((d) => ({ ...d, note: e.target.value }))
                }
                aria-label="Note for the shopper"
                placeholder="Note, e.g. Amul milk only"
                maxLength={120}
                className="min-w-0 flex-1 px-3.5"
              />
              <button
                type="button"
                aria-pressed={urgent}
                onClick={() =>
                  onDraftChange((d) => ({ ...d, urgent: !d.urgent }))
                }
                className={`inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
                  urgent
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                    : "border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                }`}
              >
                {urgent ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Zap className="h-4 w-4 text-[#390099]" />
                )}
                Urgent
              </button>
            </div>

            {/* On phones this stays above the bottom menu */}
            {(items.length > 0 || error) && (
              <div className="fixed inset-x-4 bottom-[108px] z-30 space-y-2 md:bottom-4 lg:static">
                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#ff0054]/40 bg-[#FFFFFF] p-3 text-sm font-medium text-[#ff0054] shadow-lg lg:shadow-none"
                  >
                    {error}
                  </p>
                )}
                {items.length > 0 && (
                  <Button
                    type="button"
                    size="lg"
                    disabled={sending}
                    onClick={sendList}
                    className="w-full shadow-[0_10px_24px_-6px_rgba(57,0,153,0.5)] disabled:opacity-100 lg:shadow-sm"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {sending
                        ? "Sending..."
                        : goingIsMe
                          ? `Save my list • ${countLabel(items.length)}`
                          : `Send ${countLabel(items.length)} • ${goingName}`}
                    </span>
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
