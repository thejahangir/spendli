"use client";

import { useState } from "react";
import { Check, ChevronDown, RotateCcw, Search, X } from "lucide-react";
import type { MarketRequest, Profile } from "@/types/database";
import { describeList, toLocalDay } from "@/lib/market-list";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectMenu } from "@/components/ui/select-menu";
import { StickyDateGroup } from "@/components/ui/sticky-date-group";
import { Collapse } from "@/components/ui/collapse";

interface PastListsProps {
  requests: MarketRequest[];
  members: Profile[];
  profile: Profile;
  onSendAgain: (request: MarketRequest) => void;
}

const PAGE_SIZE = 8;

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDay(d.toISOString());
}

const finishedAt = (r: MarketRequest) => r.completed_at ?? r.created_at;

export function PastLists({
  requests,
  members,
  profile,
  onSendAgain,
}: PastListsProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState<string | null>(null);

  if (requests.length === 0) return null;

  const nameOf = (id: string | null) =>
    id === profile.id
      ? "You"
      : (members.find((m) => m.id === id)?.full_name.split(" ")[0] ?? "Family");

  const q = search.trim().toLowerCase();
  const weekStart = daysAgoIso(6);
  const matching = requests
    .filter((r) => {
      if (filter === "all") return true;
      if (filter === "week") return toLocalDay(finishedAt(r)) >= weekStart;
      return r.created_by === filter || r.assigned_to === filter;
    })
    .filter((r) => {
      if (!q) return true;
      const itemNames = (r.market_request_items ?? []).map((i) => i.item_name);
      return [r.title, nameOf(r.created_by), nameOf(r.assigned_to), ...itemNames]
        .join(" ")
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => finishedAt(b).localeCompare(finishedAt(a)));

  const todayIso = getTodayIso();
  const yesterdayIso = daysAgoIso(1);
  const groups = new Map<string, MarketRequest[]>();
  for (const r of matching.slice(0, visible)) {
    const day = toLocalDay(finishedAt(r));
    groups.set(day, [...(groups.get(day) ?? []), r]);
  }

  return (
    <section className="space-y-3">
      <h3 className="text-base font-medium text-[#000000]">Past lists</h3>

      {requests.length > 3 && (
        <div className="grid gap-2 sm:grid-cols-[1fr_270px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-4 h-4 w-4 text-[#000000]/50" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisible(PAGE_SIZE);
              }}
              aria-label="Search past lists"
              placeholder="Search an item or person"
              className="pl-10 pr-12"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#000000]/60"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <SelectMenu
            ariaLabel="Show lists"
            value={filter}
            options={[
              { value: "all", label: "All lists" },
              { value: "week", label: "Last 7 days" },
              ...members.map((m) => ({
                value: m.id,
                label:
                  m.id === profile.id
                    ? "My lists"
                    : `${m.full_name.split(" ")[0]}'s lists`,
              })),
            ]}
            onChange={(value) => {
              setFilter(value);
              setVisible(PAGE_SIZE);
            }}
          />
        </div>
      )}

      {matching.length === 0 && (
        <p className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] px-4 py-6 text-center text-sm text-[#000000]">
          No past lists match. Try another word or choose All lists.
        </p>
      )}

      {[...groups.entries()].map(([day, list]) => (
        <StickyDateGroup
          key={day}
          label={
            day === todayIso
              ? "Today"
              : day === yesterdayIso
                ? "Yesterday"
                : formatShortDate(day)
          }
          stickyTopClass="top-16"
        >
          <ul className="space-y-2">
            {list.map((r) => {
              const open = openId === r.id;
              return (
                <li
                  key={r.id}
                  className="rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : r.id)}
                    className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[#000000]">
                        {describeList(r).name}
                      </span>
                      <span className="block truncate text-xs text-[#000000]/75">
                        {nameOf(r.assigned_to)} bought •{" "}
                        {r.payment_method === "cash" ? "Cash" : "Bank / UPI"}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-[#9e0059]">
                      {formatCurrency(Number(r.total_spent || 0))}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#390099] transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <Collapse open={open}>
                    <div className="space-y-3 border-t border-[#DFE3E8] px-4 py-3">
                      <ul className="space-y-1.5">
                        {(r.market_request_items ?? []).map((it) => (
                          <li
                            key={it.id}
                            className="flex items-center gap-2 text-sm text-[#000000]"
                          >
                            {it.is_bought ? (
                              <Check className="h-4 w-4 shrink-0 text-[#008000]" />
                            ) : (
                              <X className="h-4 w-4 shrink-0 text-[#000000]/50" />
                            )}
                            <span className="min-w-0 flex-1 break-words">
                              {it.item_name}
                              {!it.is_bought && " (not bought)"}
                            </span>
                            <span className="shrink-0 text-xs">
                              {it.quantity_label}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="text-xs text-[#000000]/75">
                        Asked by{" "}
                        {r.created_by === profile.id
                          ? "you"
                          : nameOf(r.created_by)}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full sm:w-auto"
                        onClick={() => onSendAgain(r)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        Send again
                      </Button>
                    </div>
                  </Collapse>
                </li>
              );
            })}
          </ul>
        </StickyDateGroup>
      ))}

      {matching.length > visible && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => setVisible((v) => v + PAGE_SIZE)}
        >
          Show more
        </Button>
      )}
    </section>
  );
}
