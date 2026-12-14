"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  History,
  Lightbulb,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { WeeklyHouseholdBrief } from "@/types/database";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { PastBriefsModal } from "@/components/past-briefs-modal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface WeeklyBriefCardProps {
  householdId: string;
  profileId?: string;
  sundayBriefTime?: string | null;
}

function format12HourTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "5:00 PM";
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function WeeklyBriefCard({
  householdId,
  profileId,
  sundayBriefTime,
}: WeeklyBriefCardProps) {
  const [currentBrief, setCurrentBrief] =
    useState<WeeklyHouseholdBrief | null>(null);
  const [pastBriefs, setPastBriefs] = useState<WeeklyHouseholdBrief[]>([]);
  const [shouldShowOnCurrentDay, setShouldShowOnCurrentDay] = useState(false);
  const [effectiveBriefTime, setEffectiveBriefTime] = useState(
    sundayBriefTime || "17:00"
  );
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [localClosed, setLocalClosed] = useState(false);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBrief = useCallback(async () => {
    try {
      const tzOffset = new Date().getTimezoneOffset();
      let preferredTime = sundayBriefTime || "";
      if (!preferredTime && profileId && typeof window !== "undefined") {
        preferredTime =
          window.localStorage.getItem(`spendli_sunday_brief_time_${profileId}`) ||
          "";
      }
      if (!preferredTime) preferredTime = "17:00";

      const res = await fetch(
        `/api/brief/weekly?tzOffset=${tzOffset}&briefTime=${encodeURIComponent(
          preferredTime
        )}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        currentBrief?: WeeklyHouseholdBrief | null;
        pastBriefs?: WeeklyHouseholdBrief[];
        isSunday?: boolean;
        isSundayReady?: boolean;
        sundayBriefTime?: string;
        isDevelopment?: boolean;
      };

      const brief = data.currentBrief || null;
      const showByDayRule = Boolean(
        data.isDevelopment || data.isSundayReady || (!data.isSundayReady && data.isSunday === true && data.sundayBriefTime === undefined)
      );

      // Respect local fallback dismissal when running before SQL migration 010
      let closedInStorage = false;
      if (brief && typeof window !== "undefined") {
        closedInStorage =
          window.localStorage.getItem(
            `spendli_brief_closed_${householdId}_${brief.week_start_date}`
          ) === "1";
      }

      setCurrentBrief(brief);
      setPastBriefs(data.pastBriefs || []);
      setEffectiveBriefTime(data.sundayBriefTime || preferredTime);
      setShouldShowOnCurrentDay(showByDayRule);
      setLocalClosed(closedInStorage);
    } catch {
      // Fail silently so dashboard widgets stay clean
    } finally {
      setLoading(false);
    }
  }, [householdId, profileId, sundayBriefTime]);

  useEffect(() => {
    setLoading(true);
    setClosing(false);
    loadBrief();
  }, [householdId, loadBrief]);

  async function handleRefreshBrief() {
    setError(null);
    setRefreshing(true);
    try {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const res = await fetch("/api/brief/weekly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tzOffsetMinutes }),
      });
      const data = (await res.json()) as {
        currentBrief?: WeeklyHouseholdBrief;
        pastBriefs?: WeeklyHouseholdBrief[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not refresh weekly brief.");
        return;
      }
      if (data.currentBrief) {
        setCurrentBrief(data.currentBrief);
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(
            `spendli_brief_closed_${householdId}_${data.currentBrief.week_start_date}`
          );
        }
        setLocalClosed(false);
      }
      if (data.pastBriefs) {
        setPastBriefs(data.pastBriefs);
      }
    } catch {
      setError("Could not reach Spendli right now. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCloseBanner(e: React.MouseEvent) {
    e.stopPropagation();
    if (!currentBrief) return;

    setClosing(true);

    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        `spendli_brief_closed_${householdId}_${currentBrief.week_start_date}`,
        "1"
      );
    }

    if (!currentBrief.id.startsWith("preview-")) {
      fetch("/api/brief/weekly", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ briefId: currentBrief.id, is_dismissed: true }),
      }).catch(() => {
        // Already tucked locally
      });
    }

    setTimeout(() => {
      setLocalClosed(true);
      setCurrentBrief((prev) =>
        prev ? { ...prev, is_dismissed: true } : prev
      );
      setClosing(false);
    }, 220);
  }

  // Only render on Sunday in production, or every day in development, while brief is active & not closed
  if (
    loading ||
    !shouldShowOnCurrentDay ||
    !currentBrief ||
    currentBrief.is_dismissed ||
    localClosed
  ) {
    return null;
  }

  const payload = currentBrief.summary_payload;
  const pct = Number(payload.percent_change || 0);
  const isSpendingLowerOrFlat = pct <= 0;
  const drift = payload.top_spending_drift;
  const driftDelta = Number(drift.delta_percent || 0);
  const isDriftUp = driftDelta > 10;
  const errands = payload.errands_snapshot;

  return (
    <>
      {/* Sleek Closeable Sunday Brief Banner */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setDetailsOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setDetailsOpen(true);
          }
        }}
        className={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#1e96fc]/30 bg-[#FFFFFF] px-4 py-3 text-left shadow-[0_2px_10px_-2px_rgba(30,150,252,0.12)] transition-all duration-200 hover:border-[#1e96fc]/60 hover:shadow-md ${
          closing
            ? "pointer-events-none -translate-y-1 scale-[0.98] opacity-0"
            : "translate-y-0 scale-100 opacity-100"
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1e96fc]/10 text-[#1e96fc]">
            <Sparkles className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[#1e96fc]">
                Sunday Brief
              </span>
              <span className="rounded-full bg-[#008000]/10 px-2 py-0.5 text-[10px] font-medium text-[#008000]">
                60-sec read
              </span>
              <span className="hidden items-center gap-1 text-[11px] font-normal text-[#000000]/65 sm:inline-flex">
                • {formatShortDate(currentBrief.week_start_date)} –{" "}
                {formatShortDate(currentBrief.week_end_date)}
              </span>
            </div>

            <p className="mt-0.5 truncate text-sm font-medium text-[#000000]">
              {payload.headline}
            </p>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span className="tabular-nums text-[#000000]/80">
                {formatCurrency(payload.total_spent)} this week
              </span>
              <span
                className={
                  isSpendingLowerOrFlat ? "text-[#008000]" : "text-[#D97706]"
                }
              >
                ({pct > 0 ? `+${pct}%` : `${pct}%`})
              </span>
              {errands.pending_count > 0 && (
                <span className="text-[#1e96fc]">
                  • {errands.pending_count} pending{" "}
                  {errands.pending_count === 1 ? "errand" : "errands"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden items-center gap-1 rounded-xl bg-[#1e96fc]/10 px-3 py-1.5 text-xs font-medium text-[#1e96fc] transition-colors group-hover:bg-[#1e96fc] group-hover:text-[#FFFFFF] sm:inline-flex">
            View Brief
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
          <ChevronRight className="h-4 w-4 text-[#1e96fc] sm:hidden" />

          <button
            type="button"
            aria-label="Close Sunday brief banner"
            onClick={handleCloseBanner}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#000000]/60 transition-colors hover:bg-[#F8F9FA] hover:text-[#000000]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Smooth Expanded Modal for Full 60-Second Brief */}
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1e96fc]/10 px-2.5 py-0.5 text-xs font-medium text-[#1e96fc]">
                <Sparkles className="h-3.5 w-3.5" />
                Sunday Household Brief
              </span>
              <span className="inline-flex items-center rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#008000]">
                60-sec read
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-normal text-[#000000]/70">
                <Calendar className="h-3.5 w-3.5" />
                {formatShortDate(currentBrief.week_start_date)} –{" "}
                {formatShortDate(currentBrief.week_end_date)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2.5 py-0.5 text-[11px] font-medium text-[#000000]/75 border border-[#DFE3E8]">
                <Clock className="h-3 w-3 text-[#1e96fc]" />
                Sundays at {format12HourTime(effectiveBriefTime)}
              </span>
            </div>
            <DialogTitle className="pt-2 text-lg font-medium leading-snug text-[#000000]">
              {payload.headline}
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {error && (
              <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/5 px-3 py-2 text-xs font-medium text-[#E11D48]">
                {error}
              </div>
            )}

            {/* 1. Spending Pulse & Top Drift */}
            <div className="space-y-2.5 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/65">
                    1. Spending Pulse &amp; Top Drift
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-medium tabular-nums text-[#000000]">
                      {formatCurrency(payload.total_spent)}
                    </span>
                    <span className="text-xs font-normal text-[#000000]/70">
                      vs {formatCurrency(payload.previous_week_spent)} prior week
                    </span>
                  </div>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                    isSpendingLowerOrFlat
                      ? "bg-[#008000]/10 text-[#008000]"
                      : "bg-[#D97706]/15 text-[#D97706]"
                  }`}
                >
                  {isSpendingLowerOrFlat ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                  {pct > 0 ? `+${pct}%` : `${pct}%`}
                </span>
              </div>

              <div className="border-t border-dashed border-[#DFE3E8] pt-2.5">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    isDriftUp
                      ? "bg-[#E11D48]/10 text-[#E11D48]"
                      : "bg-[#1e96fc]/10 text-[#1e96fc]"
                  }`}
                >
                  Top Shift: {drift.category} (
                  {driftDelta > 0 ? `+${driftDelta}%` : `${driftDelta}%`})
                </span>
                <p className="mt-1.5 text-sm font-normal leading-relaxed text-[#000000]/85">
                  {drift.insight}
                </p>
              </div>
            </div>

            {/* 2. Errands Check-In */}
            <div className="space-y-2.5 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#000000]/65">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#1e96fc]" />
                  2. Errands Check-In
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-xs font-medium text-[#008000]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {errands.completed_count} Completed
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#D97706]/15 px-2.5 py-0.5 text-xs font-medium text-[#D97706]">
                    <Clock className="h-3.5 w-3.5" />
                    {errands.pending_count} Pending
                  </span>
                </div>
              </div>

              {errands.top_pending_items.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {errands.top_pending_items.slice(0, 3).map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-[#DFE3E8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#000000]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs font-normal text-[#008000]">
                  All family errands are cleared for now!
                </p>
              )}
            </div>

            {/* 3. One Smart Move for Next Week */}
            <div className="space-y-2 rounded-2xl border border-[#008000]/30 bg-gradient-to-br from-[#1e96fc]/10 to-[#008000]/10 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#008000] text-[#FFFFFF]">
                  <Lightbulb className="h-4 w-4" />
                </span>
                <p className="text-xs font-medium text-[#008000]">
                  3. One Smart Move for Next Week
                </p>
              </div>
              <p className="text-sm font-normal leading-relaxed text-[#000000]">
                {payload.actionable_tip}
              </p>
            </div>

            {/* Modal Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#DFE3E8] pt-4">
              <button
                type="button"
                disabled={refreshing}
                onClick={handleRefreshBrief}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-4 text-xs font-medium text-[#000000] transition-colors hover:border-[#1e96fc] hover:bg-[#FFFFFF] disabled:opacity-55 sm:text-sm"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#1e96fc] ${
                    refreshing ? "animate-spin" : ""
                  }`}
                />
                {refreshing ? "Refreshing..." : "Refresh Brief"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setDetailsOpen(false);
                  setTimeout(() => setHistoryOpen(true), 120);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#390099] px-4 text-xs font-medium text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#2a0073] sm:text-sm"
              >
                <History className="h-4 w-4" />
                Past Briefs ({pastBriefs.length})
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PastBriefsModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        briefs={pastBriefs}
      />
    </>
  );
}
