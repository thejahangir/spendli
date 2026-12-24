import { createRecordId } from "@/lib/add-spend-helpers";
import { deductPurseForExpense } from "@/lib/household-actions";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import {
  recordPriceBookEntry,
  syncPantryCyclesFromPurchase,
} from "@/lib/smart-saving-helpers";
import { createClient } from "@/lib/supabase/client";
import type { Household, PaymentMethod } from "@/types/database";

/** Everything needed to save a spend, now or when the internet is back */
export interface NewSpend {
  /** The same on every try, so a spend is never added twice */
  id: string;
  household_id: string;
  user_id: string;
  /** Who added it, for the alert */
  who: string;
  amount: number;
  category: string;
  note: string | null;
  jar_id: string | null;
  expense_date: string;
  payment_method: PaymentMethod;
  is_private: boolean;
  is_recurring: boolean;
  receipt_url: string | null;
  /** For Price Memory, like "1 kg" */
  unit: string;
  price_id: string;
  /** The big spend the family was asked about, and that is bought now */
  ask_id?: string;
}

/** Nobody knows if it arrived. It is safe to send the same spend again. */
export class NoInternetError extends Error {}

/** So nobody waits for a save that cannot work */
export function checkInternet() {
  if (!navigator.onLine) throw new NoInternetError("Offline");
}

const SAVE_MS = 15_000;
const PHOTO_MS = 30_000;

function inTime<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new NoInternetError("Too slow")),
      ms
    );
    Promise.resolve(work)
      .then(resolve, () => reject(new NoInternetError("No answer")))
      .finally(() => clearTimeout(timer));
  });
}

/** The database always answers with a code. Without one, it was not reached. */
const isAnswer = (error: { code?: string }) =>
  /^([0-9A-Z]{5}|PGRST\d+)$/.test(error.code ?? "");

/**
 * Saves the spend and takes it from the cash or bank balance. `isBalanceRight`
 * is false when the spend is saved but the balance is not.
 */
export async function saveSpend(
  spend: NewSpend,
  household: Household
): Promise<{ isBalanceRight: boolean }> {
  const supabase = createClient();
  const { error } = await inTime(
    supabase.rpc("add_spend", {
      p_id: spend.id,
      p_household_id: spend.household_id,
      p_amount: spend.amount,
      p_category: spend.category,
      p_note: spend.note,
      p_jar_id: spend.jar_id,
      p_day: spend.expense_date,
      p_method: spend.payment_method,
      p_private: spend.is_private,
      p_recurring: spend.is_recurring,
      p_receipt_url: spend.receipt_url,
    }),
    SAVE_MS
  );
  if (!error) return { isBalanceRight: true };
  if (!isAnswer(error)) throw new NoInternetError(error.message);
  if (!["PGRST202", "42883"].includes(error.code)) {
    throw new Error(error.message);
  }

  // The function from migration 023 is missing
  const { data, error: oldError } = await inTime(
    supabase
      .from("expenses")
      .upsert(
        {
          id: spend.id,
          household_id: spend.household_id,
          jar_id: spend.jar_id,
          user_id: spend.user_id,
          amount: spend.amount,
          category: spend.category,
          note: spend.note,
          receipt_url: spend.receipt_url,
          expense_date: spend.expense_date,
          is_recurring: spend.is_recurring,
          is_private: spend.is_private,
          payment_method: spend.payment_method,
        },
        { onConflict: "id", ignoreDuplicates: true }
      )
      .select("id"),
    SAVE_MS
  );
  if (oldError) {
    if (!isAnswer(oldError)) throw new NoInternetError(oldError.message);
    throw new Error(oldError.message);
  }
  // It was there already, so nobody knows if the balance was changed
  if (!data.length) return { isBalanceRight: false };
  const isBalanceRight = await deductPurseForExpense(
    household,
    spend.amount,
    spend.payment_method
  ).catch(() => false);
  return { isBalanceRight };
}

/** Where the bill photo is kept. Null when it could not be saved. */
export async function saveBillPhoto(
  spend: NewSpend,
  photo: File
): Promise<string | null> {
  const ext = photo.name.split(".").pop() || "jpg";
  const path = `${spend.household_id}/${spend.user_id}/${spend.id}.${ext}`;
  const { error } = await inTime(
    createClient().storage.from("receipts").upload(path, photo, {
      upsert: false,
    }),
    PHOTO_MS
  );
  if (!error) return path;
  const status = String(
    (error as { statusCode?: string | number }).statusCode ?? ""
  );
  // It arrived on an earlier try
  if (status === "409") return path;
  if (!status) throw new NoInternetError(error.message);
  return null;
}

/**
 * What follows once a spend is saved: the alert, Price Memory, refill reminders
 * and the question to the family. Never fails. Returns how to take it back.
 */
export async function afterSpendSaved(
  spend: NewSpend
): Promise<() => Promise<void>> {
  const supabase = createClient();
  if (spend.ask_id) {
    // When this fails, the question stays on Home and can be closed there
    void supabase
      .from("spend_asks")
      .update({ status: "bought" })
      .eq("id", spend.ask_id)
      .then(() => {});
  }
  // The rest is seen by the whole family, so private spends must never reach it
  if (spend.is_private) return async () => {};

  pushFamilyAlert({
    householdId: spend.household_id,
    ...expensePhoneAlert(
      spend.who,
      spend.amount,
      spend.category,
      spend.note,
      spend.id
    ),
  });
  const label = spend.note || spend.category;
  let undo = async () => {};
  try {
    const undoPantry = await syncPantryCyclesFromPurchase({
      householdId: spend.household_id,
      itemNames: [{ name: label, quantity: spend.unit || undefined }],
      boughtDate: spend.expense_date,
    });
    undo = undoPantry;
    if (spend.unit || spend.note) {
      await recordPriceBookEntry({
        id: spend.price_id,
        householdId: spend.household_id,
        itemName: label,
        unitLabel: spend.unit || "1 Unit",
        unitPrice: spend.amount,
        storeOrNote: label,
        recordedDate: spend.expense_date,
      });
      undo = async () => {
        await undoPantry();
        await supabase
          .from("price_book_entries")
          .delete()
          .eq("id", spend.price_id);
      };
    }
  } catch {
    // Only helper data for tips and reminders, so no need to worry the person
  }
  return undo;
}

export const newSpendIds = () => ({
  id: createRecordId(),
  price_id: createRecordId(),
});
