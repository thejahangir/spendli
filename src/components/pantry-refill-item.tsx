"use client";

import { useState } from "react";
import { Check, PackageOpen, Plus } from "lucide-react";
import type {
  Household,
  MarketRequest,
  PantryCycle,
  Profile,
} from "@/types/database";
import { pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { addDaysIso, daysUntilIso } from "@/lib/smart-saving-helpers";

interface PantryRefillItemProps {
  cycle: PantryCycle;
  profile: Profile;
  household: Household;
  marketRequests: MarketRequest[];
  onRefresh: () => Promise<void>;
}

export function PantryRefillItem({
  cycle,
  profile,
  household,
  marketRequests,
  onRefresh,
}: PantryRefillItemProps) {
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [failed, setFailed] = useState(false);

  const daysLeft = daysUntilIso(cycle.next_expected_date);

  async function handleAddToBringHome() {
    setAdding(true);
    setFailed(false);
    try {
      const supabase = createClient();
      let requestId = marketRequests.find((r) => r.status !== "completed")?.id;

      if (!requestId) {
        const { data: createdReq, error } = await supabase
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
        if (error || !createdReq) throw error ?? new Error("List not created");
        requestId = createdReq.id as string;
        pushFamilyAlert({
          householdId: household.id,
          kind: "market",
          title: `${profile.full_name} asked to Bring Home`,
          body: "Kitchen Refill List • Tap to view items",
        });
      }

      const { error: itemError } = await supabase
        .from("market_request_items")
        .insert({
          request_id: requestId,
          item_name: cycle.item_name,
          quantity_label: cycle.default_quantity || "1 Pack",
          category: "Groceries",
          is_bought: false,
        });
      if (itemError) throw itemError;
      setAdded(true);

      // Move the next reminder ahead by 7 days so this one clears once added
      await supabase
        .from("pantry_cycles")
        .update({ next_expected_date: addDaysIso(cycle.next_expected_date, 7) })
        .eq("id", cycle.id);
      await onRefresh();
    } catch {
      setFailed(true);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
          <PackageOpen className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#000000]">
            {cycle.item_name} may run out{" "}
            {daysLeft <= 0
              ? "now"
              : `in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`}
          </p>
          <p className="mt-0.5 text-xs font-normal text-[#000000]/75">
            You usually buy it every {cycle.average_days_between_orders} days
          </p>
          {failed && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#ff0054]">
              Something went wrong. Please check your Bring Home list.
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={adding || added}
        onClick={handleAddToBringHome}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#390099] px-4 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073] disabled:opacity-60"
      >
        {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {added ? "Added!" : adding ? "Adding..." : "Add to Bring Home"}
      </button>
    </div>
  );
}
