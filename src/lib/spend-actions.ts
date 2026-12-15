import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";
import type { PaymentMethod } from "@/types/database";

const FRIENDLY: Record<string, string> = {
  NOT_YOURS:
    "This spend cannot be changed. It may be deleted, or someone else added it.",
  HELPER_PAY:
    "This is a helper's pay. Change the amount on the Helpers & Monthly Pay page.",
};

export interface SpendChange {
  amount: number;
  note: string;
  category: string;
  jarId: string;
  method: PaymentMethod;
  day: string;
}

/** Also corrects the cash or bank balance. Throws when nothing was changed. */
export async function changeSpend(id: string, change: SpendChange) {
  const { error } = await createClient().rpc("change_expense", {
    p_id: id,
    p_amount: change.amount,
    p_note: change.note,
    p_category: change.category,
    p_jar_id: change.jarId || null,
    p_method: change.method,
    p_day: change.day,
  });
  if (!error) return;
  // The function from migration 013 is missing
  if (["PGRST202", "42883"].includes(error.code)) {
    throw new FriendlyError(
      "This page is being updated. Changing a spend will work a little later."
    );
  }
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  throw code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

/** A link to the bill photo that works for a few minutes. */
export async function getBillPhoto(path: string): Promise<string> {
  const { data, error } = await createClient()
    .storage.from("receipts")
    .createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
