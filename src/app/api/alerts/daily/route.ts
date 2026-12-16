import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { daysTo, dueText } from "@/lib/bills";
import {
  pushIsReady,
  sendToPhones,
  type StoredSubscription,
} from "@/lib/push-server";
import { formatCurrency } from "@/lib/utils";
import type { Bill } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

const PAGE = 500;

/**
 * Bill reminders while Spendli is closed. Runs every morning, see vercel.json.
 * A bill is mentioned on the day its reminder starts, on the day itself and
 * when it is one day late, plus whenever a person asked for "tomorrow".
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !pushIsReady()) {
    return NextResponse.json({ ok: true, skipped: "not-configured" });
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  // The day in India, where the server is not
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const inDays = (n: number) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000)
      .toISOString()
      .slice(0, 10);

  let sent = 0;
  for (let from = 0; ; from += PAGE) {
    // All that can be reminded of, and late ones somebody put off
    const { data, error } = await supabase
      .from("bills")
      .select("*, bill_snoozes(user_id, remind_on)")
      .eq("status", "active")
      .gte("due_date", inDays(-60))
      .lte("due_date", inDays(31))
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("daily alerts:", error.message);
      return NextResponse.json({ ok: false }, { status: 500 });
    }
    const bills = data as Array<
      Bill & { bill_snoozes: Array<{ user_id: string; remind_on: string }> }
    >;

    const due = bills.filter((bill) => {
      const days = daysTo(bill.due_date, today);
      return (
        [bill.remind_days, 0, -1].includes(days) ||
        // Once paid, the next date is far away and nobody is reminded
        (days <= bill.remind_days &&
          bill.bill_snoozes.some((s) => s.remind_on <= today))
      );
    });
    const homes = [...new Set(due.map((b) => b.household_id))];
    if (homes.length) {
      const [phonesRes, mutedRes] = await Promise.all([
        supabase
          .from("push_subscriptions")
          .select("household_id, user_id, endpoint, subscription")
          .in("household_id", homes),
        supabase
          .from("profiles")
          .select("id")
          .in("household_id", homes)
          .contains("alerts_off", ["bills"]),
      ]);
      const muted = new Set((mutedRes.data ?? []).map((p) => p.id as string));
      const phones = (
        (phonesRes.data ?? []) as Array<
          StoredSubscription & { household_id: string }
        >
      ).filter((p) => !muted.has(p.user_id));

      for (const bill of due) {
        const days = daysTo(bill.due_date, today);
        const isDay = [bill.remind_days, 0, -1].includes(days);
        const snoozes = new Map(
          bill.bill_snoozes.map((s) => [s.user_id, s.remind_on])
        );
        const amount = Number(bill.amount || 0);
        sent += await sendToPhones(
          supabase,
          phones.filter((p) => {
            if (p.household_id !== bill.household_id) return false;
            const until = snoozes.get(p.user_id);
            return until ? until <= today : isDay;
          }),
          {
            title: `${bill.name}: ${dueText(bill.due_date, today)}`,
            body:
              amount > 0 ? `About ${formatCurrency(amount)}` : "Tap to see it",
            about: {
              type: "bill",
              id: bill.id,
              dueDate: bill.due_date,
              amount,
            },
          }
        );
      }
    }
    if (bills.length < PAGE) break;
  }

  await supabase.from("bill_snoozes").delete().lte("remind_on", today);
  // Screen time and errors are kept for about a year
  const yearAgo = new Date(Date.now() - 400 * 86_400_000).toISOString();
  await supabase.from("app_visits").delete().lt("started_at", yearAgo);
  await supabase.from("app_errors").delete().lt("at", yearAgo);
  await supabase
    .from("app_page_days")
    .delete()
    .lt("day", yearAgo.slice(0, 10));

  return NextResponse.json({ ok: true, sent });
}
