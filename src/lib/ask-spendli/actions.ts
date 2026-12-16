import type { Household, Profile } from "@/types/database";
import { createRecordId, formatExactAmount } from "@/lib/add-spend-helpers";
import {
  adjustHouseholdBalances,
  deductPurseForExpense,
} from "@/lib/household-actions";
import { buildListTitle, summarizeItems } from "@/lib/market-list";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import {
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { createClient } from "@/lib/supabase/client";
import type { AskAction } from "@/lib/ask-spendli/types";
import { formatCurrency } from "@/lib/utils";

/** Runs in the browser, and only after the person tapped the button. */

export interface ActionPeople {
  profile: Profile;
  household: Household;
}

export interface ActionResult {
  message: string;
  /** Puts everything back. Returns the message to show. */
  undo: () => Promise<string>;
}

type Action<K extends AskAction["kind"]> = Extract<AskAction, { kind: K }>;

/**
 * `id` stays the same when the person taps again after a failure, so a spend
 * can never be added twice.
 */
export async function saveSpend(
  id: string,
  action: Action<"add_spend">,
  { profile, household }: ActionPeople
): Promise<ActionResult> {
  const supabase = createClient();
  const method = action.paymentMethod || "cash";
  const label = action.item || action.category;
  const { error } = await supabase.from("expenses").upsert(
    {
      id,
      household_id: household.id,
      jar_id: action.jarId || null,
      user_id: profile.id,
      amount: action.amount,
      category: action.category,
      note: action.item || null,
      receipt_url: null,
      expense_date: action.date,
      is_recurring: false,
      is_private: action.isPrivate,
      payment_method: method,
    },
    { onConflict: "id" }
  );
  if (error) throw error;

  // Saved. Problems from here on are shown as a note, never as "not saved".
  const balanceUpdated = await deductPurseForExpense(
    household,
    action.amount,
    method
  ).catch(() => false);

  let undoExtras = async () => {};
  if (!action.isPrivate) {
    pushFamilyAlert({
      householdId: household.id,
      ...expensePhoneAlert(
        profile.full_name,
        action.amount,
        action.category,
        action.item || null,
        id
      ),
    });
    try {
      const undoPantry = await syncPantryCyclesFromPurchase({
        householdId: household.id,
        itemNames: [{ name: label, quantity: action.quantity || undefined }],
        boughtDate: action.date,
      });
      undoExtras = undoPantry;
      // Without a quantity the price could not be compared with anything
      if (action.item && action.quantity) {
        const priceId = createRecordId();
        await recordPriceBookEntry({
          id: priceId,
          householdId: household.id,
          itemName: action.item,
          unitLabel: action.quantity,
          unitPrice: action.amount,
          storeOrNote: action.item,
          recordedDate: action.date,
        });
        undoExtras = async () => {
          await undoPantry();
          await supabase.from("price_book_entries").delete().eq("id", priceId);
        };
      }
    } catch {
      // Only helper data for tips and reminders
    }
  }

  const summary = `${formatExactAmount(action.amount)} for ${label}`;
  return {
    message: `Saved ${summary}.${
      balanceUpdated ? "" : " Please check your cash and bank balance."
    }`,
    undo: async () => {
      const { data, error: undoError } = await supabase
        .from("expenses")
        .delete()
        .eq("id", id)
        .select("id");
      if (undoError) throw undoError;
      // Nothing deleted means it was already removed elsewhere: no second refund
      if (data?.length) {
        if (balanceUpdated) {
          const refunded = await adjustHouseholdBalances(household, {
            cashDelta: method === "cash" ? action.amount : 0,
            bankDelta: method === "bank" ? action.amount : 0,
          }).catch(() => false);
          if (!refunded) {
            return `${summary} was removed. Please check your cash and bank balance.`;
          }
        }
        await undoExtras().catch(() => {});
      }
      return `${summary} was removed.`;
    },
  };
}

/** Sends a new list, or adds the items to a list that is already open. */
export async function sendToBringHome(
  ids: { list: string; items: string[] },
  action: Action<"bring_home">,
  { profile, household }: ActionPeople
): Promise<ActionResult> {
  const supabase = createClient();
  const isNew = !action.requestId;
  const requestId = action.requestId || ids.list;
  if (isNew) {
    const { error } = await supabase.from("market_requests").upsert(
      {
        id: requestId,
        household_id: household.id,
        created_by: profile.id,
        assigned_to: null,
        title: buildListTitle(action.items, false, ""),
        status: "open",
        payment_method: "bank",
      },
      { onConflict: "id" }
    );
    if (error) throw error;
  }
  const { error } = await supabase.from("market_request_items").upsert(
    action.items.map((item, i) => ({
      id: ids.items[i],
      request_id: requestId,
      item_name: item.item_name,
      quantity_label: item.quantity_label,
      category: item.category,
      is_bought: false,
    })),
    { onConflict: "id" }
  );
  if (error) {
    // Do not leave an empty list behind for the family
    if (isNew) {
      await supabase.from("market_requests").delete().eq("id", requestId);
    }
    throw error;
  }

  const names = summarizeItems(action.items, 3);
  pushFamilyAlert({
    householdId: household.id,
    kind: "market",
    title: `${profile.full_name} asked to bring home`,
    body: names,
  });
  return {
    message: isNew ? `Sent to Bring Home: ${names}.` : `Added to the list: ${names}.`,
    undo: async () => {
      const query = isNew
        ? supabase.from("market_requests").delete().eq("id", requestId)
        : supabase
            .from("market_request_items")
            .delete()
            .in("id", ids.items.slice(0, action.items.length));
      const { error: undoError } = await query;
      if (undoError) throw undoError;
      return `${names} was removed.`;
    },
  };
}

export async function changeBudget(
  action: Action<"set_budget">
): Promise<ActionResult> {
  const setLimit = async (limit: number) => {
    const { data, error } = await createClient()
      .from("budget_jars")
      .update({ monthly_limit: limit })
      .eq("id", action.jarId)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Budget not found");
  };
  await setLimit(action.to);
  return {
    message: `${action.jarName} budget is now ${formatCurrency(action.to)} a month.`,
    undo: async () => {
      await setLimit(action.from);
      return `${action.jarName} budget is back to ${formatCurrency(action.from)}.`;
    },
  };
}
