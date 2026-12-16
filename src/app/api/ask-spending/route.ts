import { NextRequest, NextResponse } from "next/server";
import { countEvent } from "@/lib/count-event";
import { createClient } from "@/lib/supabase/server";
import {
  adviseWithAi,
  hasAi,
  translateWithAi,
  understandWithAi,
} from "@/lib/ask-spendli/ai";
import { answerQuery } from "@/lib/ask-spendli/engine";
import { findLanguage } from "@/lib/ask-spendli/languages";
import { parseQuestion } from "@/lib/ask-spendli/parse";
import { daysBetween, isIsoDay } from "@/lib/ask-spendli/periods";
import { forAskSpendli, getBillViews } from "@/lib/bills";
import { sanitizeQuery } from "@/lib/ask-spendli/sanitize";
import { withFamilyName } from "@/lib/family";
import type { AskData, AskResponse } from "@/lib/ask-spendli/types";
import {
  getHelperViews,
  isMissingTable,
  toDueVendors,
} from "@/lib/helper-pay";
import type { Bill, Expense, Profile } from "@/types/database";

// A busy AI service is tried twice, and a translation can come after that
export const maxDuration = 60;

const MAX_QUESTION = 300;
const PAGE_SIZE = 1000;
const MAX_SPENDS = 10_000;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The phone knows the local day. It is only trusted when it is close to ours. */
function readToday(value: unknown): string {
  const ours = new Date().toISOString().slice(0, 10);
  return isIsoDay(value) && Math.abs(daysBetween(ours, value)) <= 1 ? value : ours;
}

/** All spends since 1 January last year, newest first. */
async function loadExpenses(
  supabase: Supabase,
  householdId: string,
  today: string
): Promise<Expense[]> {
  const all: Expense[] = [];
  while (all.length < MAX_SPENDS) {
    const { data, error } = await supabase
      .from("expenses")
      .select(
        "id, household_id, jar_id, user_id, amount, category, note, expense_date, is_recurring, is_private, payment_method, created_at"
      )
      .eq("household_id", householdId)
      .gte("expense_date", `${Number(today.slice(0, 4)) - 1}-01-01`)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(all.length, all.length + PAGE_SIZE - 1);
    if (error) throw error;
    all.push(...((data ?? []) as unknown as Expense[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return all;
}

async function loadData(
  supabase: Supabase,
  me: Profile,
  householdId: string,
  today: string,
  utcOffset: number
): Promise<AskData> {
  const from = (table: string, columns = "*") =>
    supabase.from(table).select(columns).eq("household_id", householdId);
  const [
    household,
    members,
    jars,
    goals,
    vendors,
    helperPayments,
    helperAbsences,
    bills,
    pantry,
    prices,
    marketRequests,
    shopping,
    expenses,
  ] = await Promise.all([
    supabase.from("households").select("*").eq("id", householdId).single(),
    from("profiles").order("created_at"),
    from("budget_jars").order("created_at"),
    from("goal_jars").order("target_date"),
    from("vendors").order("due_date"),
    from("helper_payments").order("paid_on", { ascending: false }),
    from("helper_absences").is("settled_by", null),
    from("bills"),
    from("pantry_cycles"),
    from("price_book_entries")
      .order("recorded_date", { ascending: false })
      .limit(600),
    from("market_requests", "*, market_request_items(*)")
      .order("created_at", { ascending: false })
      .limit(60),
    from("shopping_list").eq("is_checked", false),
    loadExpenses(supabase, householdId, today),
  ]);
  if (household.error) throw household.error;
  // A missing part would give a wrong total, so do not answer from half the data
  const needed = [members, jars, vendors, marketRequests, shopping];
  const failed = needed.find((r) => r.error);
  if (failed?.error) throw failed.error;

  const helperError = helperPayments.error || helperAbsences.error;
  const hasHelperTables = !isMissingTable(helperError);
  if (helperError && hasHelperTables) throw helperError;

  // Missing until migration 015 has been run
  if (bills.error && !isMissingTable(bills.error)) throw bills.error;

  const rows = <T>(result: { data: unknown }) => (result.data ?? []) as T[];
  return {
    today,
    utcOffset,
    me,
    household: household.data,
    members: rows<Profile>(members).map(withFamilyName),
    jars: rows(jars),
    goals: rows(goals),
    expenses,
    vendors: hasHelperTables
      ? toDueVendors(
          getHelperViews(
            rows(vendors),
            rows(helperPayments),
            rows(helperAbsences),
            today
          )
        )
      : rows(vendors),
    ...forAskSpendli(getBillViews(rows<Bill>(bills), [], today)),
    pantry: rows(pantry),
    prices: rows(prices),
    marketRequests: rows(marketRequests),
    shopping: rows(shopping),
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const question = String(body.question ?? "").trim().slice(0, MAX_QUESTION);
    if (!question) {
      return NextResponse.json(
        { error: "Please pick or type a question first." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }
    const { data: me } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (!me?.household_id) {
      return NextResponse.json(
        { error: "Join or create your family home first." },
        { status: 400 }
      );
    }

    const today = readToday(body.today);
    const offset = Number(body.utcOffset);
    const data = await loadData(
      supabase,
      withFamilyName(me as Profile),
      me.household_id,
      today,
      Number.isFinite(offset) && Math.abs(offset) <= 14 * 60 ? offset : 0
    );
    const previous = sanitizeQuery(
      body.previous,
      data.members.map((m) => m.id)
    );
    const recent = (Array.isArray(body.recent) ? body.recent : [])
      .slice(-3)
      .map((q) => String(q).slice(0, MAX_QUESTION));

    const local = parseQuestion(question, {
      ...data,
      previous,
      names: [
        ...data.goals.map((g) => g.title),
        ...data.vendors.map((v) => v.name),
        ...data.subscriptions.map((s) => s.title),
        ...data.suggestions.map((s) => s.title),
        ...data.pantry.map((p) => p.item_name),
        ...data.prices.map((p) => p.item_name),
      ].filter((name) => name.trim().length > 2),
    });
    let query = local.query;
    if (!local.sure && hasAi()) {
      const understood = await understandWithAi(question, data, previous, recent);
      if (!understood) {
        await countEvent(supabase, "ask_failed");
        // A wrong guess would look like a real answer, so ask to try again
        return NextResponse.json(
          {
            error:
              "I could not understand this one right now, my AI helper is busy. Try again in a moment, or ask it in simpler words.",
          },
          { status: 503 }
        );
      }
      query = understood;
    }

    const advice =
      query.intent === "advice" && hasAi()
        ? await adviseWithAi(question, data)
        : null;
    const answer = advice ?? answerQuery(query, data);
    // Spends older than this are not loaded, so say so instead of showing zero
    const oldest = `${Number(today.slice(0, 4)) - 1}-01-01`;
    if (query.period && query.period.from < oldest) {
      answer.note = `${answer.note ? `${answer.note} ` : ""}I can look back to January ${oldest.slice(0, 4)}. Older months are in Month Wise Summary.`;
    }

    const response: AskResponse = { ...answer, query, byAi: advice !== null };
    const language = findLanguage(body.language);
    if (language.name !== "English") {
      // Private spends are never sent to AI, not even to translate them
      const translated =
        hasAi() && !answer.hasPrivate
          ? await translateWithAi(answer, language)
          : null;
      if (translated) Object.assign(response, translated);
      else {
        const reason = answer.hasPrivate
          ? "This stays in English because it may include your private spends, and those are never sent to AI."
          : `Could not write this in ${language.name} right now.`;
        response.note = `${answer.note ? `${answer.note} ` : ""}${reason}`;
      }
    }
    await countEvent(supabase, "ask");
    return NextResponse.json(response);
  } catch (error) {
    console.error("ask-spending error:", error);
    await countEvent(await createClient(), "ask_failed");
    return NextResponse.json(
      { error: "Could not answer right now. Please try again." },
      { status: 500 }
    );
  }
}
