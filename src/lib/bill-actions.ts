import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";
import type { Bill, BillPayment, PaymentMethod } from "@/types/database";

/** Saving for Upcoming Bills. Every function throws when it did not work. */

const FRIENDLY: Record<string, string> = {
  ALREADY_PAID:
    "Someone in the family has just paid or changed this bill. Close this to see it.",
  BILL_NOT_FOUND: "This bill was stopped on another phone.",
  SPEND_USED: "This spend is already used for a bill, or was deleted.",
};

function toFriendly(error: { message: string }): Error {
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  return code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

export type BillDraft = Omit<Bill, "status" | "created_at">;

/** The same ids on every retry, so nothing is added twice. */
export async function addBills(bills: BillDraft[]) {
  const { error } = await createClient()
    .from("bills")
    .upsert(bills, { onConflict: "id" });
  if (error) throw error;
}

/** Fails when the bill was paid or stopped meanwhile, so nothing is undone. */
export async function changeBill(
  bill: Bill,
  changes: Partial<Omit<Bill, "id" | "household_id" | "created_at">>
) {
  const { data, error } = await createClient()
    .from("bills")
    .update(changes)
    .eq("id", bill.id)
    .eq("due_date", bill.due_date)
    .eq("status", bill.status)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new FriendlyError(FRIENDLY.ALREADY_PAID);
}

/** Everything is saved together or not at all. Returns the saved amount. */
export async function payBill(pay: {
  id: string;
  bill: Bill;
  kind: BillPayment["kind"];
  amount?: number;
  method?: PaymentMethod;
  paidOn: string;
  jarId?: string;
  expenseId?: string;
}): Promise<number> {
  const { data, error } = await createClient().rpc("pay_bill", {
    p_payment_id: pay.id,
    p_bill_id: pay.bill.id,
    p_due_date: pay.bill.due_date,
    p_kind: pay.kind,
    p_amount: pay.amount ?? 0,
    p_method: pay.method ?? "bank",
    p_paid_on: pay.paidOn,
    p_jar_id: pay.jarId || null,
    p_expense_id: pay.expenseId ?? null,
  });
  if (error) throw toFriendly(error);
  return Number(data ?? 0);
}

export async function undoBillPayment(paymentId: string) {
  const { error } = await createClient().rpc("undo_bill_payment", {
    p_payment_id: paymentId,
  });
  if (error) throw toFriendly(error);
}
