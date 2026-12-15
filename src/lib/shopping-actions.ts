import { FriendlyError } from "@/lib/budget-actions";
import type { NewItem } from "@/lib/market-list";
import { createClient } from "@/lib/supabase/client";
import type { PaymentMethod, ShoppingItem } from "@/types/database";

/** Saving for the Shopping List. Every function throws when it did not work. */

const NOT_SET_UP =
  "This page is being updated. Adding and paying will work a little later.";

const FRIENDLY: Record<string, string> = {
  CHANGED:
    "The list was just changed on another phone. Close this, check the list and try again.",
  NOT_FAMILY: "This person is not in your family home any more.",
};

function toFriendly(error: { message: string; code?: string }): Error {
  // A column or function from migration 012 is missing
  if (["PGRST204", "PGRST202", "42703", "42883"].includes(error.code ?? "")) {
    return new FriendlyError(NOT_SET_UP);
  }
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  return code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

/** The same ids on every retry, so nothing is added twice. */
export async function addShoppingItems(
  householdId: string,
  profileId: string,
  items: Array<NewItem & { id: string }>,
  urgent: boolean
) {
  const { error } = await createClient()
    .from("shopping_list")
    .upsert(
      items.map((it) => ({
        id: it.id,
        household_id: householdId,
        added_by: profileId,
        item_name: it.item_name,
        quantity_label: it.quantity_label,
        category: it.category,
        is_urgent: urgent,
      })),
      { onConflict: "id" }
    );
  if (error) throw toFriendly(error);
}

export async function changeShoppingItem(
  id: string,
  change: Partial<
    Pick<
      ShoppingItem,
      "item_name" | "quantity_label" | "category" | "is_urgent" | "estimated_cost"
    >
  >
) {
  const { data, error } = await createClient()
    .from("shopping_list")
    .update(change)
    .eq("id", id)
    .select("id");
  if (error) throw toFriendly(error);
  if (!data?.length) {
    throw new FriendlyError("This was removed on another phone.");
  }
}

/** Runs after the Undo time is over. */
export async function deleteShoppingItem(id: string) {
  const { error } = await createClient()
    .from("shopping_list")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

/** Removes finished things only. Their spends stay saved. */
export async function clearBought(householdId: string, upTo: string) {
  const { error } = await createClient()
    .from("shopping_list")
    .delete()
    .eq("household_id", householdId)
    .lte("settled_at", upTo);
  if (error) throw error;
}

export interface TripPart {
  amount: number;
  category: string;
  note: string;
  jarId: string;
  itemIds: string[];
}

/** Saves the spends, the balance and the items together. Returns the total. */
export async function finishShopping(trip: {
  id: string;
  itemIds: string[];
  parts: TripPart[];
  method: PaymentMethod;
  day: string;
}): Promise<number> {
  const { data, error } = await createClient().rpc("finish_shopping", {
    p_trip_id: trip.id,
    p_item_ids: trip.itemIds,
    p_parts: trip.parts.map((p) => ({
      amount: p.amount,
      category: p.category,
      note: p.note,
      jar_id: p.jarId,
      item_ids: p.itemIds,
    })),
    p_method: trip.method,
    p_day: trip.day,
  });
  if (error) throw toFriendly(error);
  return Number(data ?? trip.parts.reduce((sum, p) => sum + p.amount, 0));
}

export async function undoShopping(tripId: string) {
  const { error } = await createClient().rpc("undo_shopping", {
    p_trip_id: tripId,
  });
  if (error) throw toFriendly(error);
}

/** Moves items to a Bring Home list. */
export async function sendShoppingItems(send: {
  requestId: string;
  itemIds: string[];
  assignedTo: string | null;
  title: string;
}) {
  const { error } = await createClient().rpc("send_shopping_items", {
    p_request_id: send.requestId,
    p_item_ids: send.itemIds,
    p_assigned_to: send.assignedTo,
    p_title: send.title,
  });
  if (error) throw toFriendly(error);
}
