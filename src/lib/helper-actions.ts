import type {
  HelperAbsence,
  HelperKind,
  HelperPayment,
  PaymentMethod,
  Vendor,
} from "@/types/database";
import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";

/** Saving for Helpers & Monthly Pay. Every function throws when it did not work. */

const FRIENDLY: Record<string, string> = {
  ALREADY_PAID: "Someone in the family has already paid this. Close this to see it.",
  CHANGED: "This was just changed on another phone. Close this and open it again.",
  EARLY_USED: "This money was already taken off a later pay. Undo that pay first.",
  HELPER_NOT_FOUND: "This was deleted on another phone.",
};

function toFriendly(error: { message: string }): Error {
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  return code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

export interface HelperDraft {
  id: string;
  household_id: string;
  name: string;
  default_amount: number;
  kind: HelperKind;
  pay_day: number;
  due_date: string;
  /** Left out when editing, so the paid months stay as they are */
  start_month?: string;
}

/** The same ids on every retry, so nobody is added twice. */
export async function saveHelpers(helpers: HelperDraft[]) {
  const { error } = await createClient()
    .from("vendors")
    .upsert(helpers, { onConflict: "id" });
  if (error) throw error;
}

/** Runs after the Undo time is over. The spends stay in Spendli. */
export async function deleteHelper(vendor: Vendor) {
  const { error } = await createClient()
    .from("vendors")
    .delete()
    .eq("id", vendor.id);
  if (error) throw error;
}

/** Everything is saved together or not at all. Returns the saved amount. */
export async function payHelper(pay: {
  id: string;
  vendor: Vendor;
  kind: HelperPayment["kind"];
  month: string;
  amount: number;
  method: PaymentMethod;
  paidOn: string;
  category: string;
  note: string;
  jarId: string;
  absentDays: number;
  absences: HelperAbsence[];
  earlyUsed: number;
}): Promise<number> {
  const { data, error } = await createClient().rpc("pay_helper", {
    p_payment_id: pay.id,
    p_vendor_id: pay.vendor.id,
    p_kind: pay.kind,
    p_month: pay.month,
    p_amount: pay.amount,
    p_method: pay.method,
    p_paid_on: pay.paidOn,
    p_category: pay.category,
    p_note: pay.note,
    p_jar_id: pay.jarId || null,
    p_absent_days: pay.absentDays,
    p_absence_ids: pay.absences.map((a) => a.id),
    p_early_used: pay.earlyUsed,
  });
  if (error) throw toFriendly(error);
  return Number(data ?? pay.amount);
}

export async function undoHelperPayment(paymentId: string) {
  const { error } = await createClient().rpc("undo_helper_payment", {
    p_payment_id: paymentId,
  });
  if (error) throw toFriendly(error);
}

export async function addAbsence(
  vendor: Vendor,
  day: string,
  profileId: string
) {
  const { error } = await createClient().from("helper_absences").insert({
    household_id: vendor.household_id,
    vendor_id: vendor.id,
    absent_on: day,
    added_by: profileId,
  });
  // 23505: this day is already marked, perhaps by someone else
  if (error?.code === "23505") {
    throw new FriendlyError("This day is already marked.");
  }
  if (error) throw error;
}

export async function removeAbsence(absenceId: string) {
  const { error } = await createClient()
    .from("helper_absences")
    .delete()
    .eq("id", absenceId);
  if (error) throw error;
}
