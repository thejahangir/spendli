import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  askAnswerAlert,
  expensePhoneAlert,
  replyAlert,
  type ReplyKind,
} from "@/lib/alerts";
import { billBudget, daysTo, findMatches, getBillViews } from "@/lib/bills";
import { withFamilyName } from "@/lib/family";
import { sendToFamily } from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, getTodayIso, isRecordId } from "@/lib/utils";
import type {
  Bill,
  BillPayment,
  BudgetJar,
  Expense,
  Profile,
  SpendAsk,
} from "@/types/database";

export const runtime = "nodejs";

/**
 * The buttons on phone alerts. The service worker calls this while Spendli is
 * closed, with the login of the phone. The answer is shown as a new alert.
 */
interface Answer {
  title: string;
  body: string;
  /** Adds an Undo button */
  undoId?: string;
}

interface Asked {
  action?: string;
  id?: string;
  dueDate?: string;
  paymentId?: string;
  /** The day on the phone. The server may still be in yesterday. */
  today?: string;
  text?: string;
}

const done = (answer?: Answer) => NextResponse.json({ ok: true, ...answer });
const failed = (status = 500) => NextResponse.json({ ok: false }, { status });

/** The day on the phone, when it can be right */
function dayOfPhone(day?: string): string {
  const server = getTodayIso();
  return day &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Math.abs(daysTo(day, server)) <= 1
    ? day
    : server;
}

function moveDay(day: string, by: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return failed(401);

  const asked = ((await request.json().catch(() => null)) ?? {}) as Asked;
  if (!isRecordId(asked.id)) return failed(400);

  const { data: row } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (!row?.household_id) return failed(403);
  const me = withFamilyName(row as Profile);

  switch (asked.action) {
    case "bill-paid":
      return billPaid(supabase, me, asked);
    case "bill-undo": {
      const { error } = await supabase.rpc("undo_bill_payment", {
        p_payment_id: asked.id,
      });
      if (error) return failed();
      return done({
        title: "Put back",
        body: "The bill is waiting to be paid again.",
      });
    }
    case "bill-later": {
      const { error } = await supabase.from("bill_snoozes").upsert({
        user_id: me.id,
        bill_id: asked.id,
        remind_on: moveDay(dayOfPhone(asked.today), 1),
      });
      return error ? failed() : done();
    }
    case "heart":
    case "ask":
    case "answer":
      return reply(supabase, me, asked.id, asked.action, asked.text);
    case "ask-yes":
      return answerAsk(supabase, me, asked.id, "yes");
    case "ask-talk":
      return answerAsk(supabase, me, asked.id, "talk");
    default:
      return failed(400);
  }
}

/** Answers somebody who asks about a big spend */
async function answerAsk(
  supabase: SupabaseClient,
  me: Profile,
  askId: string,
  answer: "yes" | "talk"
) {
  const { data } = await supabase
    .from("spend_asks")
    .select("*")
    .eq("id", askId)
    .maybeSingle();
  const ask = data as SpendAsk | null;
  if (!ask) return failed(404);
  if (ask.status !== "open") {
    return done({
      title: "Already settled",
      body: `There is nothing left to answer about ${ask.what}.`,
    });
  }
  const { error } = await supabase.from("spend_ask_answers").upsert(
    {
      ask_id: ask.id,
      user_id: me.id,
      household_id: ask.household_id,
      answer,
    },
    { onConflict: "ask_id,user_id" }
  );
  if (error) return failed();
  await sendToFamily(
    supabase,
    {
      householdId: ask.household_id,
      senderId: me.id,
      kind: "spends",
      onlyUserId: ask.asked_by,
    },
    askAnswerAlert(me.full_name, answer, ask)
  ).catch(() => 0);
  return done();
}

async function billPaid(
  supabase: SupabaseClient,
  me: Profile,
  { id, dueDate, paymentId, today }: Asked
) {
  if (!isRecordId(paymentId) || !dueDate) return failed(400);
  const { data } = await supabase
    .from("bills")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const bill = data as Bill | null;
  if (!bill) return failed(404);
  const already = {
    title: `${bill.name} is already paid`,
    body: "It was marked before. Nothing was added twice.",
  };
  if (bill.due_date !== dueDate) return done(already);

  const day = dayOfPhone(today);
  const [spendsRes, paymentsRes, jarsRes] = await Promise.all([
    supabase
      .from("expenses")
      .select("*")
      .eq("household_id", me.household_id)
      .eq("is_private", false)
      .gte("expense_date", moveDay(day, -62))
      .order("expense_date", { ascending: false }),
    supabase
      .from("bill_payments")
      .select("*")
      .eq("household_id", me.household_id),
    supabase
      .from("budget_jars")
      .select("*")
      .eq("household_id", me.household_id),
  ]);
  // Without these the money could be counted twice
  if (spendsRes.error || paymentsRes.error) return failed();
  const payments = paymentsRes.data as BillPayment[];
  const view = getBillViews([bill], payments, day)[0];
  if (!view || view.amount <= 0) return failed(409);

  // When the family has added this spend already, it is only ticked off
  const match = findMatches(
    [view],
    spendsRes.data as Expense[],
    payments,
    day
  )[0];
  const jars = (jarsRes.data ?? []) as BudgetJar[];
  const { data: saved, error } = await supabase.rpc("pay_bill", {
    p_payment_id: paymentId,
    p_bill_id: bill.id,
    p_due_date: bill.due_date,
    p_kind: match ? "linked" : "paid",
    p_amount: view.amount,
    p_method: "bank",
    p_paid_on: day,
    p_jar_id: bill.jar_id || billBudget(bill.name, jars) || null,
    p_expense_id: match?.spend.id ?? null,
  });
  if (error) {
    return error.message.includes("ALREADY_PAID") ? done(already) : failed();
  }

  const amount = Number(saved ?? view.amount);
  if (!match) {
    await sendToFamily(
      supabase,
      { householdId: bill.household_id, senderId: me.id, kind: "spends" },
      expensePhoneAlert(me.full_name, amount, bill.category, bill.name)
    ).catch(() => 0);
  }
  return done({
    title: `${bill.name} is paid`,
    body: match
      ? `Matched with the ${formatCurrency(amount)} your family already added.`
      : `${formatCurrency(amount)} added as a spend from Bank or UPI.`,
    undoId: paymentId,
  });
}

async function reply(
  supabase: SupabaseClient,
  me: Profile,
  spendId: string,
  kind: ReplyKind,
  text?: string
) {
  const words = kind === "answer" ? text?.trim().slice(0, 200) : null;
  if (kind === "answer" && !words) return failed(400);

  const { data } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", spendId)
    .maybeSingle();
  const spend = data as Expense | null;
  if (!spend) return failed(404);

  const { error } = await supabase.from("spend_replies").upsert(
    {
      expense_id: spend.id,
      household_id: spend.household_id,
      user_id: me.id,
      kind,
      body: words,
    },
    { onConflict: "expense_id,user_id,kind" }
  );
  if (error) return failed();

  // A reply goes to who added the spend. An answer goes to who asked.
  let receivers = [spend.user_id];
  if (kind === "answer") {
    const { data: asks } = await supabase
      .from("spend_replies")
      .select("user_id")
      .eq("expense_id", spend.id)
      .eq("kind", "ask");
    receivers = (asks ?? []).map((a) => a.user_id as string);
  }
  await Promise.all(
    receivers.map((onlyUserId) =>
      sendToFamily(
        supabase,
        {
          householdId: spend.household_id,
          senderId: me.id,
          kind: "spends",
          onlyUserId,
        },
        replyAlert(me.full_name, kind, spend, words)
      ).catch(() => 0)
    )
  );
  return done();
}
