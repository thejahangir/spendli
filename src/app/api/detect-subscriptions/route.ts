import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  Expense,
  RecurringSubscription,
  SubscriptionBillingCycle,
} from "@/types/database";

interface CandidateGroup {
  key: string;
  title: string;
  amounts: number[];
  dates: string[];
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    now.setDate(now.getDate() + days);
    return now.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function daysBetween(olderIso: string, newerIso: string): number {
  const a = new Date(`${olderIso}T00:00:00`).getTime();
  const b = new Date(`${newerIso}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round(Math.abs(b - a) / (1000 * 60 * 60 * 24));
}

function isNearAmount(a: number, b: number): boolean {
  if (a <= 0 || b <= 0) return false;
  const diff = Math.abs(a - b);
  return diff <= Math.max(15, Math.max(a, b) * 0.05);
}

const SUBSCRIPTION_HINT_REGEX =
  /(netflix|prime|hotstar|disney|spotify|youtube|apple|icloud|learning|byju|club|gym|membership|ott|sony|zee|jio|airtel|subscription|broadband|wifi|cable|recharge|insurance)/i;

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const { data: profileRow } = await supabase
      .from("profiles")
      .select("household_id")
      .eq("id", user.id)
      .maybeSingle();

    const householdId = profileRow?.household_id;
    if (!householdId) {
      return NextResponse.json({ detectedCount: 0, subscriptions: [] });
    }

    const lookback = new Date();
    lookback.setDate(lookback.getDate() - 400);
    const lookbackIso = lookback.toISOString().slice(0, 10);

    const [expensesRes, existingRes] = await Promise.all([
      supabase
        .from("expenses")
        .select("*")
        .eq("household_id", householdId)
        .gte("expense_date", lookbackIso)
        .order("expense_date", { ascending: true }),
      supabase
        .from("recurring_subscriptions")
        .select("*")
        .eq("household_id", householdId)
        .order("next_due_date", { ascending: true }),
    ]);

    const expenses = (expensesRes.data as Expense[]) || [];
    const existing = (existingRes.data as RecurringSubscription[]) || [];

    const existingTitles = new Set(
      existing.map((s) => `${s.title.toLowerCase().trim()}::${s.billing_cycle}`)
    );

    const groups = new Map<string, CandidateGroup>();
    for (const exp of expenses) {
      const amt = Number(exp.amount || 0);
      if (amt <= 0) continue;
      const rawLabel = (exp.note || exp.category || "").trim();
      if (!rawLabel) continue;

      const normalizedTitle = rawLabel
        .replace(/^(bills|rent|other|others|personal)\s*[:—-]\s*/i, "")
        .trim();
      const bucketKey = `${normalizedTitle.toLowerCase()}::${Math.round(amt / 10)}`;

      // Find an existing group with same normalized title and near amount
      let matchedKey: string | null = null;
      for (const [k, g] of groups.entries()) {
        if (
          g.title.toLowerCase() === normalizedTitle.toLowerCase() &&
          isNearAmount(g.amounts[g.amounts.length - 1], amt)
        ) {
          matchedKey = k;
          break;
        }
      }

      const key = matchedKey || bucketKey;
      const current = groups.get(key) || {
        key,
        title: normalizedTitle,
        amounts: [],
        dates: [],
      };
      current.amounts.push(amt);
      current.dates.push(exp.expense_date);
      groups.set(key, current);
    }

    const toInsert: Array<{
      household_id: string;
      title: string;
      amount: number;
      billing_cycle: SubscriptionBillingCycle;
      next_due_date: string;
      status: "active";
      detected_automatically: boolean;
    }> = [];

    for (const group of groups.values()) {
      let cycle: SubscriptionBillingCycle | null = null;
      let cycleDays = 30;

      if (group.dates.length >= 2) {
        const prevDate = group.dates[group.dates.length - 2];
        const lastDate = group.dates[group.dates.length - 1];
        const gap = daysBetween(prevDate, lastDate);
        if (gap >= 25 && gap <= 35) {
          cycle = "monthly";
          cycleDays = 30;
        } else if (gap >= 350 && gap <= 380) {
          cycle = "yearly";
          cycleDays = 365;
        }
      } else if (SUBSCRIPTION_HINT_REGEX.test(group.title)) {
        cycle = /yearly|annual/i.test(group.title) ? "yearly" : "monthly";
        cycleDays = cycle === "yearly" ? 365 : 30;
      }

      if (!cycle) continue;

      const dedupeKey = `${group.title.toLowerCase().trim()}::${cycle}`;
      if (existingTitles.has(dedupeKey)) continue;
      existingTitles.add(dedupeKey);

      const latestAmount = Math.round(group.amounts[group.amounts.length - 1]);
      const latestDate = group.dates[group.dates.length - 1];
      let nextDue = addDaysIso(latestDate, cycleDays);
      const todayIso = new Date().toISOString().slice(0, 10);
      while (nextDue < todayIso) {
        nextDue = addDaysIso(nextDue, cycleDays);
      }

      toInsert.push({
        household_id: householdId,
        title: group.title.slice(0, 60),
        amount: latestAmount,
        billing_cycle: cycle,
        next_due_date: nextDue,
        status: "active",
        detected_automatically: true,
      });
    }

    let inserted: RecurringSubscription[] = [];
    if (toInsert.length > 0) {
      const { data: insertedRows } = await supabase
        .from("recurring_subscriptions")
        .insert(toInsert)
        .select("*");
      inserted = (insertedRows as RecurringSubscription[]) || [];
    }

    return NextResponse.json({
      detectedCount: inserted.length,
      subscriptions: [...existing, ...inserted],
    });
  } catch (error) {
    console.error("detect-subscriptions error:", error);
    return NextResponse.json(
      { error: "Could not scan repeat charges right now." },
      { status: 500 }
    );
  }
}
