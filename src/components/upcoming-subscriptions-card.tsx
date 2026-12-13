"use client";

import { useState } from "react";
import { AlertCircle, Check, RefreshCw, Repeat, XCircle } from "lucide-react";
import type { RecurringSubscription } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { addDaysIso, daysUntilIso } from "@/lib/smart-saving-helpers";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface UpcomingSubscriptionsCardProps {
  subscriptions: RecurringSubscription[];
  onRefresh: () => Promise<void>;
  variant?: "home" | "full";
}

export function UpcomingSubscriptionsCard({
  subscriptions,
  onRefresh,
  variant = "home",
}: UpcomingSubscriptionsCardProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  const dueSoonSubs = activeSubs.filter((s) => {
    const days = daysUntilIso(s.next_due_date);
    return days <= 3 && days >= -7;
  });

  const displaySubs = variant === "full" ? activeSubs : dueSoonSubs;

  async function handleKeep(sub: RecurringSubscription) {
    setBusyId(sub.id);
    try {
      const supabase = createClient();
      const stepDays = sub.billing_cycle === "yearly" ? 365 : 30;
      const nextDue = addDaysIso(sub.next_due_date, stepDays);
      await supabase
        .from("recurring_subscriptions")
        .update({ next_due_date: nextDue })
        .eq("id", sub.id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkCancelled(sub: RecurringSubscription) {
    setBusyId(sub.id);
    try {
      const supabase = createClient();
      await supabase
        .from("recurring_subscriptions")
        .update({ status: "cancelled" })
        .eq("id", sub.id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleScanNow() {
    setScanning(true);
    setScanNotice(null);
    try {
      const res = await fetch("/api/detect-subscriptions", { method: "POST" });
      const data = (await res.json()) as {
        detectedCount?: number;
        error?: string;
      };
      if (res.ok) {
        setScanNotice(
          data.detectedCount && data.detectedCount > 0
            ? `Found ${data.detectedCount} repeat ${
                data.detectedCount === 1 ? "charge" : "charges"
              }!`
            : "No new hidden subscriptions found."
        );
        await onRefresh();
      } else {
        setScanNotice(data.error || "Could not scan right now.");
      }
    } finally {
      setScanning(false);
    }
  }

  if (variant === "home" && dueSoonSubs.length === 0) {
    return null;
  }

  return (
    <Card className="bg-[#FFFFFF]">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ff0054]/10 text-[#ff0054]">
            <Repeat className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base text-[#000000]">
              Upcoming Repeat Charges
            </CardTitle>
            <p className="text-xs font-normal text-[#000000]/70">
              Subscriptions &amp; auto-renewing bills due soon
            </p>
          </div>
        </div>

        {variant === "full" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={scanning}
            onClick={handleScanNow}
            className="h-10"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#390099] ${
                scanning ? "animate-spin" : ""
              }`}
            />
            {scanning ? "Scanning..." : "Scan Repeat Charges"}
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-3 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
        {scanNotice && (
          <div className="rounded-xl border border-[#390099]/30 bg-[#390099]/5 px-3 py-2 text-xs font-medium text-[#390099]">
            {scanNotice}
          </div>
        )}

        {displaySubs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFE3E8] bg-[#F8F9FA] px-4 py-6 text-center">
            <p className="text-sm font-medium text-[#000000]">
              No repeat subscriptions detected yet
            </p>
            <p className="mt-1 text-xs font-normal text-[#000000]/70">
              Tap &ldquo;Scan Repeat Charges&rdquo; to spot Netflix, apps, or
              memberships before they renew.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {displaySubs.map((sub) => {
              const daysLeft = daysUntilIso(sub.next_due_date);
              const isUrgent = daysLeft <= 3;

              return (
                <div
                  key={sub.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isUrgent && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#ff0054]/10 px-2 py-0.5 text-[11px] font-medium text-[#ff0054]">
                            <AlertCircle className="h-3 w-3" />
                            {daysLeft <= 0
                              ? "Due Today"
                              : `In ${daysLeft} ${
                                  daysLeft === 1 ? "day" : "days"
                                }`}
                          </span>
                        )}
                        <span className="rounded-full bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium capitalize text-[#000000] border border-[#DFE3E8]">
                          {sub.billing_cycle}
                        </span>
                      </div>
                      <h4 className="mt-1.5 truncate text-base font-medium text-[#000000]">
                        {sub.title}
                      </h4>
                      <p className="text-xs font-normal text-[#000000]/70">
                        Renews {formatShortDate(sub.next_due_date)}
                      </p>
                    </div>

                    <p className="shrink-0 text-lg font-medium tabular-nums text-[#ff0054]">
                      {formatCurrency(Number(sub.amount || 0))}
                    </p>
                  </div>

                  <div className="grid grid-cols-12 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => handleKeep(sub)}
                      className="col-span-5 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] px-3 text-xs font-medium text-[#000000] transition-colors hover:bg-[#390099]/10 hover:text-[#390099] disabled:opacity-50"
                    >
                      <Check className="h-4 w-4 text-[#9e0059]" />
                      Keep
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => handleMarkCancelled(sub)}
                      className="col-span-7 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#ff0054] px-3 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#a30a0a] disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span className="truncate">Mark Cancelled</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
