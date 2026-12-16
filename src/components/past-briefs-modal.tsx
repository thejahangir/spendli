"use client";

import {
  Calendar,
  CheckCircle2,
  Clock,
  Lightbulb,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { WeeklyHouseholdBrief } from "@/types/database";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PastBriefsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  briefs: WeeklyHouseholdBrief[];
}

export function PastBriefsModal({
  open,
  onOpenChange,
  briefs,
}: PastBriefsModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
            <Calendar className="h-5 w-5 text-[#1e96fc]" />
            Past Sunday Briefs ({briefs.length})
          </DialogTitle>
        </DialogHeader>

        <div className="mt-3 max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          {briefs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] px-4 py-10 text-center">
              <p className="text-sm font-medium text-[#000000]">
                No weekly briefs archived yet
              </p>
              <p className="mt-1 text-xs font-normal text-[#000000]/70">
                Your calm 60-second family updates appear here every Sunday
                evening or whenever you tap Generate Brief.
              </p>
            </div>
          ) : (
            briefs.map((brief) => {
              const p = brief.summary_payload;
              const pct = Number(p.percent_change || 0);
              const isLower = pct <= 0;
              const drift = p.top_spending_drift;
              const errands = p.errands_snapshot;

              return (
                <div
                  key={brief.id}
                  className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4"
                >
                  {/* Week Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1e96fc]/10 px-2.5 py-0.5 text-xs font-medium text-[#1e96fc]">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatShortDate(brief.week_start_date)} –{" "}
                      {formatShortDate(brief.week_end_date)}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isLower
                          ? "bg-[#008000]/10 text-[#008000]"
                          : "bg-[#D97706]/15 text-[#D97706]"
                      }`}
                    >
                      {isLower ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingUp className="h-3.5 w-3.5" />
                      )}
                      {pct > 0 ? `+${pct}%` : `${pct}%`} vs prior week
                    </span>
                  </div>

                  {/* Headline */}
                  <p className="text-sm font-medium leading-relaxed text-[#000000]">
                    {p.headline}
                  </p>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/65">
                        Weekly Spend &amp; Drift
                      </p>
                      <p className="mt-1 text-base font-medium tabular-nums text-[#000000]">
                        {formatCurrency(p.total_spent)}{" "}
                        <span className="text-xs font-normal text-[#000000]/70">
                          (was {formatCurrency(p.previous_week_spent)})
                        </span>
                      </p>
                      <p className="mt-1 text-xs font-normal text-[#000000]/80">
                        <span className="font-medium text-[#000000]">
                          {drift.category}:
                        </span>{" "}
                        {drift.insight}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple p-3">
                      <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-[#000000]/65">
                        <ShoppingBag className="h-3 w-3 text-[#1e96fc]" />
                        Errands Snapshot
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#008000]/10 px-2.5 py-0.5 text-xs font-medium text-[#008000]">
                          <CheckCircle2 className="h-3 w-3" />
                          {errands.completed_count} Completed
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D97706]/15 px-2.5 py-0.5 text-xs font-medium text-[#D97706]">
                          <Clock className="h-3 w-3" />
                          {errands.pending_count} Pending
                        </span>
                      </div>
                      {errands.top_pending_items.length > 0 && (
                        <p className="mt-1.5 truncate text-xs font-normal text-[#000000]/75">
                          Next: {errands.top_pending_items.join(", ")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Smart Move */}
                  <div className="flex items-start gap-2 rounded-xl border border-[#008000]/25 bg-[#008000]/5 px-3 py-2.5">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#008000]" />
                    <p className="text-xs font-normal leading-relaxed text-[#000000]">
                      <span className="font-medium text-[#008000]">
                        Smart Move:{" "}
                      </span>
                      {p.actionable_tip}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
