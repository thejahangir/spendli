"use client";

import { useState } from "react";
import { Check, PackageOpen, Plus } from "lucide-react";
import type { Household, MarketRequest, PantryCycle, Profile } from "@/types/database";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import {
  addDaysIso,
  daysUntilIso,
  getUpcomingRefillItems,
} from "@/lib/smart-saving-helpers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PantryRefillCardProps {
  profile: Profile;
  household: Household;
  pantryCycles: PantryCycle[];
  marketRequests: MarketRequest[];
  onRefresh: () => Promise<void>;
}

export function PantryRefillCard({
  profile,
  household,
  pantryCycles,
  marketRequests,
  onRefresh,
}: PantryRefillCardProps) {
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const dueSoon = getUpcomingRefillItems(pantryCycles);
  if (dueSoon.length === 0) return null;

  async function handleAddToMarketList(cycle: PantryCycle) {
    setAddingId(cycle.id);
    try {
      const supabase = createClient();
      const openReq = marketRequests.find((r) => r.status !== "completed");
      let targetRequestId = openReq?.id;

      if (!targetRequestId) {
        const { data: createdReq } = await supabase
          .from("market_requests")
          .insert({
            household_id: household.id,
            created_by: profile.id,
            assigned_to: null,
            title: "Kitchen Refill List",
            status: "open",
            payment_method: "bank",
          })
          .select("id")
          .single();
        targetRequestId = createdReq?.id;
        if (targetRequestId) {
          pushFamilyAlert({
            householdId: household.id,
            title: `${profile.full_name} asked to Bring Home`,
            body: "Kitchen Refill List • Tap to view items",
          });
        }
      }

      if (targetRequestId) {
        await supabase.from("market_request_items").insert({
          request_id: targetRequestId,
          item_name: cycle.item_name,
          quantity_label: cycle.default_quantity || "1 Pack",
          category: "Groceries",
          is_bought: false,
        });
      }

      // Snooze next_expected_date by 7 days so card clears once added
      await supabase
        .from("pantry_cycles")
        .update({
          next_expected_date: addDaysIso(cycle.next_expected_date, 7),
        })
        .eq("id", cycle.id);

      setAddedIds((prev) => ({ ...prev, [cycle.id]: true }));
      await onRefresh();
    } finally {
      setAddingId(null);
    }
  }

  return (
    <Card className="bg-[#FFFFFF]">
      <CardHeader className="flex flex-row items-center gap-2.5 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
          <PackageOpen className="h-4 w-4" />
        </div>
        <div>
          <CardTitle className="text-base text-[#000000]">
            Running Low Soon?
          </CardTitle>
          <p className="text-xs font-normal text-[#000000]/70">
            Regular kitchen &amp; home refills coming up
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
        {dueSoon.slice(0, 3).map((cycle) => {
          const daysLeft = daysUntilIso(cycle.next_expected_date);
          const isAdded = addedIds[cycle.id];

          return (
            <div
              key={cycle.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#000000]">
                  You usually buy {cycle.item_name} every{" "}
                  {cycle.average_days_between_orders} days
                </p>
                <p className="mt-0.5 text-xs font-normal text-[#000000]/75">
                  Add {cycle.default_quantity} to your Bring Home list?{" "}
                  {daysLeft <= 0 ? "(Due now)" : `(In ${daysLeft}d)`}
                </p>
              </div>

              <button
                type="button"
                disabled={addingId === cycle.id || isAdded}
                onClick={() => handleAddToMarketList(cycle)}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#390099] px-4 text-xs font-medium text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#2a0073] disabled:opacity-60"
              >
                {isAdded ? (
                  <>
                    <Check className="h-4 w-4" />
                    Added!
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    {addingId === cycle.id
                      ? "Adding..."
                      : "Add to Market List"}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
