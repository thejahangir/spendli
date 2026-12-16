"use client";

import { buttonVariants } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { setAppBadge } from "@/lib/app-badge";
import { useBackLayer } from "@/lib/back-button";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  Heart,
  Megaphone,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  BudgetJar,
  Expense,
  Household,
  MarketRequest,
  Profile,
  ShoppingItem,
  Vendor,
} from "@/types/database";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import {
  askAlert,
  askAnswerAlert,
  replyAlert,
  showNativeNotification,
  type AlertKind,
} from "@/lib/native-notify";
import type { AlertAbout } from "@/lib/alerts";
import type { Message } from "@/lib/use-announcement";
import { useReplies } from "@/components/replies/replies-provider";
import { useSnoozedBills } from "@/lib/use-snoozed-bills";
import { usePhoneAlerts } from "@/lib/use-phone-alerts";
import { describeList, isBringHomeNote } from "@/lib/market-list";
import { createClient } from "@/lib/supabase/client";
import { dueText, isReminded, type BillView } from "@/lib/bills";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import type { AppTabId } from "@/components/tabs/home-tab";

function isBringHomeExpense(expense: Expense, requests: MarketRequest[]) {
  const note = (expense.note || "").trim();
  if (!note) return false;
  if (isBringHomeNote(note)) return true;
  return requests.some((request) => {
    const title = request.title.trim();
    if (!title) return false;
    return note === title || note.startsWith(`${title}:`);
  });
}

/** Which switch in My Profile an alert belongs to */
const ALERT_KIND: Partial<Record<AppTabId, AlertKind>> = {
  forecast: "bills",
  vendors: "bills",
  shopping: "shopping",
  market: "market",
};

export interface AppNotification {
  id: string;
  kind: "expense" | "reminder" | "shopping" | "alert" | "reply" | "news";
  title: string;
  subtitle: string;
  targetTab: AppTabId;
  timeLabel: string;
  /** Gives the phone alert its buttons */
  about?: AlertAbout;
}

interface NotificationsDrawerProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  /** The last two months */
  recentExpenses: Expense[];
  bills: BillView[];
  vendors: Vendor[];
  shoppingList: ShoppingItem[];
  marketRequests: MarketRequest[];
  /** Messages from Spendli to everyone */
  news: Message[];
  onNavigateTab: (tab: AppTabId) => void;
  onOpenBill: (id: string) => void;
  onOpenSpend: (id: string) => void;
  onOpenAsk: (id: string) => void;
  onRealtimeRefresh: () => Promise<void>;
}

export function NotificationsDrawer({
  profile,
  household,
  members,
  jars,
  monthExpenses,
  recentExpenses,
  bills,
  vendors,
  shoppingList,
  marketRequests,
  news,
  onNavigateTab,
  onOpenBill,
  onOpenSpend,
  onOpenAsk,
  onRealtimeRefresh,
}: NotificationsDrawerProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [liveEvents, setLiveEvents] = useState<AppNotification[]>([]);
  const {
    state: phoneAlerts,
    turnOn: turnOnPhoneAlerts,
    keepOn: keepPhoneAlertsOn,
  } = usePhoneAlerts(profile.id, household.id);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});
  const replies = useReplies();
  const bigSpends = useBigSpends();
  const snoozed = useSnoozedBills(
    bills.map((b) => `${b.bill.id} ${b.bill.due_date}`).join()
  );
  const marketRequestsRef = useRef(marketRequests);
  const seenPhoneAlerts = useRef<Set<string> | null>(null);
  marketRequestsRef.current = marketRequests;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load persisted read & dismissed notification IDs
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedRead = window.localStorage.getItem(
        `spendli_read_notifs_${profile.id}`
      );
      if (savedRead) setReadIds(JSON.parse(savedRead) as Record<string, boolean>);

      const savedDismissed = window.localStorage.getItem(
        `spendli_dismissed_notifs_${profile.id}`
      );
      if (savedDismissed) {
        setDismissedIds(JSON.parse(savedDismissed) as Record<string, boolean>);
      }
    } catch {
      // Ignore parse failures
    }
  }, [profile.id]);

  useEffect(keepPhoneAlertsOn, [keepPhoneAlertsOn]);

  // Subscribe to Supabase Realtime changes for the household
  useEffect(() => {
    const supabase = createClient();
    let shopTimer: ReturnType<typeof setTimeout> | null = null;
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const channel = supabase
      .channel(`spendli-realtime-${household.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "expenses",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as Expense;
          if (row.is_private && row.user_id !== profile.id) return;
          if (isBringHomeExpense(row, marketRequestsRef.current)) {
            onRealtimeRefresh();
            return;
          }
          const who =
            row.user_id === profile.id
              ? "You"
              : memberMap.get(row.user_id)?.full_name || "Family";
          setLiveEvents((prev) => [
            {
              id: `rt-exp-${row.id}`,
              kind: "expense",
              title: `${who} logged ${formatCurrency(Number(row.amount || 0))}`,
              subtitle: `${row.category}${row.note ? ` - ${row.note}` : ""}`,
              targetTab: "home",
              timeLabel: "Just now",
              about: { type: "spend", id: row.id },
            },
            ...prev.slice(0, 14),
          ]);
          onRealtimeRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "shopping_list",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as ShoppingItem;
          const who =
            row.added_by === profile.id
              ? "You"
              : memberMap.get(row.added_by)?.full_name || "Family";
          // One line for each person, however many things they add
          const id = `rt-shop-${row.added_by}`;
          setLiveEvents((prev) => {
            const before = prev.find((e) => e.id === id);
            return [
              {
                id,
                kind: "shopping",
                title: `${who} added to the Shopping List`,
                subtitle: before
                  ? `${row.item_name}, ${before.subtitle}`
                  : row.item_name,
                targetTab: "shopping",
                timeLabel: "Just now",
              },
              ...prev.filter((e) => e.id !== id).slice(0, 14),
            ];
          });
          onRealtimeRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "vendors",
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          onRealtimeRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "shopping_list",
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          // Many quick ticks in a shop need only one refresh
          if (shopTimer) clearTimeout(shopTimer);
          shopTimer = setTimeout(onRealtimeRefresh, 1500);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "market_requests",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as MarketRequest;
          const isForMe =
            row.created_by === profile.id ||
            !row.assigned_to ||
            row.assigned_to === profile.id;
          if (!isForMe) {
            onRealtimeRefresh();
            return;
          }
          const who =
            row.created_by === profile.id
              ? "You"
              : memberMap.get(row.created_by)?.full_name || "Family";
          setLiveEvents((prev) => [
            {
              id: `rt-mkt-new-${row.id}`,
              kind: "shopping",
              title: `${who} asked to bring home`,
              subtitle: `${row.title} • Tap to view items`,
              targetTab: "market",
              timeLabel: "Just now",
            },
            ...prev.slice(0, 14),
          ]);
          onRealtimeRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "market_requests",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as MarketRequest;
          const notifyRequester =
            row.status === "completed" &&
            row.created_by === profile.id &&
            row.assigned_to !== profile.id;
          if (notifyRequester) {
            const buyerName = row.assigned_to
              ? memberMap.get(row.assigned_to)?.full_name || "Family"
              : "Family";
            setLiveEvents((prev) => [
              {
                id: `mkt-bought-${row.id}`,
                kind: "expense",
                title: `${buyerName} bought your list`,
                subtitle: `${row.title} • ${formatCurrency(
                  Number(row.total_spent || 0)
                )} added to expenses`,
                targetTab: "market",
                timeLabel: "Just now",
              },
              ...prev.slice(0, 14),
            ]);
          }
          onRealtimeRefresh();
        }
      )
      .subscribe();

    return () => {
      if (shopTimer) clearTimeout(shopTimer);
      supabase.removeChannel(channel);
    };
  }, [household.id, members, onRealtimeRefresh, profile.id]);

  // Build smart reminders & recent family activity feed
  const notifications = useMemo(() => {
    const items: AppNotification[] = [
      ...news.map(
        (n): AppNotification => ({
          id: `news-${n.id}`,
          kind: "news",
          title: n.title,
          subtitle: n.body,
          targetTab: "home",
          timeLabel: `From Spendli, ${formatShortDate(n.created_at)}`,
          about: { type: "news" },
        })
      ),
      ...liveEvents,
    ];
    const seen = new Set(items.map((i) => i.id));
    const todayIso = getTodayIso();
    const memberMap = new Map(members.map((m) => [m.id, m]));

    // 0. Open Market Requests
    const openMarkets = marketRequests.filter(
      (r) =>
        r.status !== "completed" &&
        (!r.assigned_to ||
          r.assigned_to === profile.id ||
          r.created_by === profile.id)
    );
    for (const req of openMarkets) {
      const count = (req.market_request_items || []).length;
      const who =
        req.created_by === profile.id
          ? "You"
          : memberMap.get(req.created_by)?.full_name || "Family";
      const id = `rem-mkt-${req.id}-${req.status}`;
      if (!seen.has(id)) {
        seen.add(id);
        items.push({
          id,
          kind: "shopping",
          title: `${who} sent a list${
            count ? ` (${count} ${count === 1 ? "item" : "items"})` : ""
          }`,
          subtitle: describeList(req).name,
          targetTab: "market",
          timeLabel: req.status === "in_progress" ? "Shopping" : "Open",
        });
      }
    }

    // Big spends the family asks about, and the answers to mine
    for (const ask of bigSpends?.asks ?? []) {
      const add = (
        id: string,
        alert: { title: string; body: string; about: AlertAbout }
      ) =>
        items.push({
          id,
          kind: "reply",
          title: alert.title,
          subtitle: alert.body,
          targetTab: "home",
          timeLabel: "Before a big spend",
          about: alert.about,
        });
      const nameOf = (id: string) => memberMap.get(id)?.full_name || "Family";
      if (ask.asked_by === profile.id) {
        for (const a of ask.answers) {
          add(
            `ask-${ask.id}-${a.user_id}-${a.answer}`,
            askAnswerAlert(nameOf(a.user_id), a.answer, ask)
          );
        }
      } else if (!ask.answers.some((a) => a.user_id === profile.id)) {
        add(`ask-${ask.id}`, askAlert(nameOf(ask.asked_by), ask));
      }
    }

    // What the family says about a spend of mine, and answers to my questions
    const since = Date.now() - 3 * 24 * 60 * 60 * 1000;
    for (const r of replies?.all ?? []) {
      if (r.user_id === profile.id || Date.parse(r.created_at) < since) continue;
      const spend = recentExpenses.find((e) => e.id === r.expense_id);
      if (!spend) continue;
      const isForMe =
        r.kind === "answer"
          ? replies?.of(spend.id).some(
              (q) => q.kind === "ask" && q.user_id === profile.id
            )
          : spend.user_id === profile.id &&
            // Done once it is answered
            !(
              r.kind === "ask" &&
              replies?.of(spend.id).some((q) => q.kind === "answer")
            );
      if (!isForMe) continue;
      const who = memberMap.get(r.user_id)?.full_name || "Family";
      const alert = replyAlert(who, r.kind, spend, r.body);
      items.push({
        id: `reply-${r.expense_id}-${r.user_id}-${r.kind}`,
        kind: "reply",
        title: alert.title,
        subtitle: alert.body,
        targetTab: "home",
        timeLabel: "Family reply",
        about: alert.about,
      });
    }

    // 1. Bills that are late, or close enough to be reminded of
    for (const view of bills) {
      if (!snoozed) break;
      if (view.days >= 0 && !isReminded(view)) continue;
      const { bill } = view;
      const snoozedTo = snoozed[bill.id];
      if (snoozedTo > todayIso) continue;
      // A closed reminder comes back once when the bill gets late
      const id = `rem-bill-${bill.id}-${bill.due_date}${view.days < 0 ? "-late" : ""}${
        snoozedTo ? `-${snoozedTo}` : ""
      }`;
      items.push({
        id,
        kind: "alert",
        title: `${bill.name}: ${dueText(bill.due_date)}`,
        subtitle:
          view.amount > 0 ? `About ${formatCurrency(view.amount)}` : "Tap to see it",
        targetTab: "forecast",
        timeLabel: "Reminder",
        about: {
          type: "bill",
          id: bill.id,
          dueDate: bill.due_date,
          amount: view.amount,
        },
      });
    }

    // 2. Unpaid helpers/vendors
    const unpaidVendors = vendors.filter((v) => v.status === "unpaid");
    if (unpaidVendors.length > 0) {
      items.push({
        id: `rem-vendors-${unpaidVendors.length}`,
        kind: "reminder",
        title: `${unpaidVendors.length} unpaid helper${unpaidVendors.length === 1 ? "" : "s"
          } / bill${unpaidVendors.length === 1 ? "" : "s"}`,
        subtitle: unpaidVendors
          .slice(0, 2)
          .map((v) => v.name)
          .join(", "),
        targetTab: "vendors",
        timeLabel: "Reminder",
      });
    }

    // 3. Budget Jars >85%
    const sharedExpenses = monthExpenses.filter((e) => !e.is_private);
    for (const jar of jars) {
      const spent = sharedExpenses
        .filter((e) => e.jar_id === jar.id)
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const limit = Number(jar.monthly_limit || 0);
      if (limit > 0 && (spent / limit) * 100 > 85) {
        items.push({
          id: `rem-jar-${jar.id}-${Math.round(spent)}`,
          kind: "alert",
          title: `${jar.name} budget is ${Math.round((spent / limit) * 100)}% used`,
          subtitle: `${formatCurrency(spent)} of ${formatCurrency(limit)}`,
          targetTab: "jars",
          timeLabel: "Alert",
        });
      }
    }

    // 4. Shopping items waiting
    const toBuy = shoppingList.filter((i) => !i.is_checked);
    if (toBuy.length > 0) {
      items.push({
        id: `rem-shop-${toBuy.length}`,
        kind: "shopping",
        title: `${toBuy.length} item${toBuy.length === 1 ? "" : "s"
          } on Shopping List`,
        subtitle: toBuy
          .slice(0, 3)
          .map((i) => i.item_name)
          .join(", "),
        targetTab: "shopping",
        timeLabel: "List",
      });
    }

    // Bring Home purchases: only the person who asked hears that the items were bought.
    const boughtRequests = marketRequests.filter((req) => {
      if (req.status !== "completed") return false;
      if (req.created_by !== profile.id) return false;
      if (req.assigned_to === profile.id) return false;
      const completedAt = new Date(req.completed_at || req.created_at).getTime();
      return Date.now() - completedAt < 3 * 24 * 60 * 60 * 1000;
    });
    for (const req of boughtRequests) {
      const id = `mkt-bought-${req.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const buyerName = req.assigned_to
        ? memberMap.get(req.assigned_to)?.full_name || "Family"
        : "Family";
      items.push({
        id,
        kind: "expense",
        title: `${buyerName} bought your list`,
        subtitle: `${describeList(req).name} • ${formatCurrency(
          Number(req.total_spent || 0)
        )} added to expenses`,
        targetTab: "market",
        timeLabel: req.completed_at ? formatShortDate(req.completed_at) : "Bought",
      });
    }

    // 5. Recent family expenses by other members (so feed is always informative)
    for (const exp of sharedExpenses.slice(0, 6)) {
      if (exp.user_id === profile.id) continue;
      if (isBringHomeExpense(exp, marketRequests)) continue;
      const rtId = `rt-exp-${exp.id}`;
      const id = `exp-${exp.id}`;
      if (seen.has(rtId) || seen.has(id) || dismissedIds[rtId] || dismissedIds[id]) {
        continue;
      }
      const who = memberMap.get(exp.user_id)?.full_name || "Family";
      items.push({
        id,
        kind: "expense",
        title: `${who} added ${formatCurrency(Number(exp.amount || 0))}`,
        subtitle: `${exp.category}${exp.note ? ` - ${exp.note}` : ""}`,
        targetTab: "home",
        timeLabel: formatShortDate(exp.expense_date),
        about: { type: "spend", id: exp.id },
      });
    }

    return items.filter((item) => !dismissedIds[item.id]);
  }, [
    dismissedIds,
    news,
    jars,
    liveEvents,
    marketRequests,
    members,
    monthExpenses,
    profile.id,
    shoppingList,
    bills,
    vendors,
    recentExpenses,
    bigSpends,
    replies,
    snoozed,
  ]);

  const unreadCount = notifications.filter((n) => !readIds[n.id]).length;

  useBackLayer(open, () => setOpen(false));

  useEffect(() => {
    const update = () => void setAppBadge(unreadCount);
    update();
    // Alerts that came while Spendli was closed have counted on
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [unreadCount]);
  // Logged out
  useEffect(() => () => void setAppBadge(0), []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (seenPhoneAlerts.current === null) {
      try {
        const saved = window.localStorage.getItem(
          `spendli_phoned_notifs_${profile.id}`
        );
        seenPhoneAlerts.current = new Set(
          saved ? (JSON.parse(saved) as string[]) : []
        );
      } catch {
        seenPhoneAlerts.current = new Set();
      }
    }
    if (phoneAlerts !== "on" && phoneAlerts !== "off") return;

    const seen = seenPhoneAlerts.current;
    let changed = false;
    for (const item of notifications) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      changed = true;
      if (item.title.startsWith("You ")) continue;
      // Comes to the phone by itself, also when Spendli is closed
      if (item.kind === "news") continue;
      // The person who adds things already sends one alert for all of them
      if (item.targetTab === "shopping") continue;
      if (phoneAlerts === "off") continue;
      const kind = ALERT_KIND[item.targetTab] ?? "spends";
      if (profile.alerts_off?.includes(kind)) continue;
      void showNativeNotification({
        title: item.title,
        body: item.subtitle,
        about: item.about,
      });
    }
    if (changed) {
      const recent = Array.from(seen).slice(-200);
      seenPhoneAlerts.current = new Set(recent);
      try {
        window.localStorage.setItem(
          `spendli_phoned_notifs_${profile.id}`,
          JSON.stringify(recent)
        );
      } catch {
        // Ignore storage limits
      }
    }
  }, [notifications, phoneAlerts, profile.alerts_off, profile.id]);

  function persistRead(next: Record<string, boolean>) {
    setReadIds(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          `spendli_read_notifs_${profile.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage limits
      }
    }
  }

  function persistDismissed(next: Record<string, boolean>) {
    setDismissedIds(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          `spendli_dismissed_notifs_${profile.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage limits
      }
    }
  }

  function markAllRead() {
    const next = { ...readIds };
    for (const n of notifications) {
      next[n.id] = true;
    }
    persistRead(next);
  }

  function clearAll() {
    const nextDismissed = { ...dismissedIds };
    const nextRead = { ...readIds };
    for (const n of notifications) {
      nextDismissed[n.id] = true;
      nextRead[n.id] = true;
      if (n.id.startsWith("rt-exp-")) {
        nextDismissed[`exp-${n.id.slice(7)}`] = true;
      }
    }
    setLiveEvents([]);
    persistDismissed(nextDismissed);
    persistRead(nextRead);
  }

  function handleItemClick(item: AppNotification) {
    persistRead({ ...readIds, [item.id]: true });
    if (item.about?.type !== "news") setOpen(false);
    if (item.about?.type === "bill") onOpenBill(item.about.id);
    // All of it can be read right here
    else if (item.about?.type === "news") return;
    else if (item.about?.type === "ask" || item.about?.type === "ask-answer") {
      onOpenAsk(item.about.id);
    } else if (item.about) onOpenSpend(item.about.id);
    else onNavigateTab(item.targetTab);
  }

  const drawerPortal = mounted
    ? createPortal(
      <>
        <div
            className={`page-alerts-shade fixed inset-0 z-[90] bg-black/40 backdrop-blur-[1px] transition-opacity duration-300 ${
                open ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

        <aside
          aria-label="Notifications Panel"
          aria-hidden={!open}
          className={`page-alerts fixed inset-y-0 right-0 z-[100] flex w-full max-w-sm flex-col border-l border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] shadow-2xl transition-all duration-300 ease-out ${open
              ? "visible translate-x-0 opacity-100"
              : "invisible pointer-events-none translate-x-full opacity-0"
            }`}
        >
          <div className="flex items-center justify-between border-b border-[#DFE3E8] px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-medium text-[#000000]">
                  Notifications
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#ff0054]/10 px-2 py-0.5 text-xs font-medium text-[#ff0054]">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-xs font-normal text-[#000000]">
                Live family updates & reminders
              </p>
            </div>
            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl text-[#000000] hover:bg-[#F8F9FA]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {phoneAlerts !== "on" && phoneAlerts !== "unknown" && (
            <div className="border-b border-[#DFE3E8] bg-[#F8F9FA] px-5 py-3">
              <p className="text-sm font-medium text-[#000000]">
                Phone notifications are off
              </p>
              <p className="mt-0.5 text-xs font-normal text-[#000000]/70">
                Allow alerts so new family updates also appear on this phone.
              </p>
              {phoneAlerts === "blocked" ? (
                <p className="mt-2 text-xs font-medium text-[#000000]/70">
                  Turn notifications on for Spendli in your phone settings.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => void turnOnPhoneAlerts()}
                  className={buttonVariants({ size: "sm", className: "mt-2" })}
                >
                  Allow phone alerts
                </button>
              )}
            </div>
          )}

          {notifications.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-[#DFE3E8] bg-[#F8F9FA] px-5 py-2">
              <div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/10"
                  >
                    <CheckCheck className="h-4 w-4" />
                    Read all
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#ff0054] transition-colors hover:bg-[#ff0054]/10"
              >
                <Trash2 className="h-4 w-4" />
                Clear all
              </button>
            </div>
          )}

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {notifications.length === 0 ? (
              <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] p-6 text-center">
                <Sparkles className="mb-2 h-7 w-7 text-[#9e0059]" />
                <p className="text-sm font-medium text-[#000000]">
                  All caught up!
                </p>
                <p className="mt-1 text-xs font-normal text-[#000000]">
                  New family expenses and reminders will appear here live.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !readIds[item.id];
                const iconEl =
                  item.kind === "alert" ? (
                    <AlertTriangle className="h-5 w-5 text-[#ff0054]" />
                  ) : item.kind === "reminder" ? (
                    <CalendarClock className="h-5 w-5 text-[#390099]" />
                  ) : item.kind === "shopping" ? (
                    <ShoppingBag className="h-5 w-5 text-[#9e0059]" />
                  ) : item.kind === "news" ? (
                    <Megaphone className="h-5 w-5 text-[#FFFFFF]" />
                  ) : item.kind === "reply" ? (
                    <Heart className="h-5 w-5 text-[#9e0059]" />
                  ) : (
                    <Wallet className="h-5 w-5 text-[#390099]" />
                  );

                const badgeBg =
                  item.kind === "news"
                    ? "bg-gradient-to-br from-[#390099] to-[#9e0059]"
                    : item.kind === "alert"
                    ? "bg-[#ff0054]/10"
                    : item.kind === "shopping" || item.kind === "reply"
                      ? "bg-[#9e0059]/10"
                      : "bg-[#390099]/10";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex min-h-[68px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${isUnread
                        ? "border-[#390099]/40 bg-[#F8F9FA]"
                        : "border-[#DFE3E8] bg-[#FFFFFF]"
                      }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${badgeBg}`}
                    >
                      {iconEl}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[#000000]">
                          {item.title}
                        </p>
                        {isUnread && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#390099]" />
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-xs font-normal text-[#000000] ${
                          item.kind === "news"
                            ? "whitespace-pre-line break-words"
                            : "truncate"
                        }`}
                      >
                        {item.subtitle}
                      </p>
                      <p className="mt-1 text-[11px] font-normal text-[#000000]">
                        {item.timeLabel}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </>,
      document.body
    )
    : null;

  return (
    <>
      {/* Bell Icon Button */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (phoneAlerts === "ask") {
            void turnOnPhoneAlerts();
          }
        }}
        aria-label="Open notifications"
        className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#919EAB]/25 bg-[#FFFFFF] text-[#000000] transition-colors hover:bg-[#F8F9FA]"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ff0054] px-1 text-[11px] font-medium text-[#FFFFFF]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {drawerPortal}
    </>
  );
}
