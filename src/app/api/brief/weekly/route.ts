import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import type {
  BudgetJar,
  Expense,
  MarketRequest,
  ShoppingItem,
  WeeklyBriefSummaryPayload,
  WeeklyHouseholdBrief,
} from "@/types/database";

function formatIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function getLocalNow(tzOffsetMinutes?: number | null): Date {
  // Default to India Standard Time (-330) if browser did not send tzOffset
  const offset =
    typeof tzOffsetMinutes === "number" && Number.isFinite(tzOffsetMinutes)
      ? tzOffsetMinutes
      : -330;
  const nowUtcMs = Date.now();
  const localMs = nowUtcMs - offset * 60 * 1000;
  const local = new Date(localMs);
  return new Date(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    local.getUTCHours(),
    local.getUTCMinutes(),
    local.getUTCSeconds()
  );
}

function parseBriefTime(raw?: string | null): {
  hour: number;
  minute: number;
  normalized: string;
} {
  if (raw && /^([01]\d|2[0-3]):([0-5]\d)$/.test(raw.trim())) {
    const [hStr, mStr] = raw.trim().split(":");
    return {
      hour: Number(hStr),
      minute: Number(mStr),
      normalized: raw.trim(),
    };
  }
  return { hour: 17, minute: 0, normalized: "17:00" };
}

function getTargetWeekWindow(
  localNow: Date,
  isManualTrigger: boolean,
  briefTimeStr?: string | null
) {
  const dayOfWeek = localNow.getDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const hour = localNow.getHours();
  const minute = localNow.getMinutes();

  const { hour: targetHour, minute: targetMinute, normalized } =
    parseBriefTime(briefTimeStr);

  const isSunday = dayOfWeek === 0;
  const isAtOrAfterBriefTime =
    hour > targetHour || (hour === targetHour && minute >= targetMinute);
  const isSundayReady = isSunday && isAtOrAfterBriefTime;
  const isMondayMorning = dayOfWeek === 1 && hour < 12;
  const isDevelopment = process.env.NODE_ENV !== "production";
  const autoEligible = isDevelopment || isSundayReady;

  const todayMidnight = new Date(
    localNow.getFullYear(),
    localNow.getMonth(),
    localNow.getDate()
  );

  // Monday = start of Mon..Sun week.
  // If Monday morning (and not manual override to force something else), close the Mon..Sun week that ended yesterday.
  let sundayEnd: Date;
  if (isMondayMorning && !isManualTrigger) {
    sundayEnd = addDays(todayMidnight, -1);
  } else {
    const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const currentMonday = addDays(todayMidnight, -daysSinceMonday);
    sundayEnd = addDays(currentMonday, 6);
  }

  const mondayStart = addDays(sundayEnd, -6);

  // Query window for actual metrics: past 7 days vs prior 7 days (days 8-14 ago)
  const metricAnchorEnd = isMondayMorning && !isManualTrigger ? sundayEnd : todayMidnight;
  const curWindowStart = addDays(metricAnchorEnd, -6);
  const prevWindowEnd = addDays(metricAnchorEnd, -7);
  const prevWindowStart = addDays(metricAnchorEnd, -13);

  return {
    autoEligible,
    isSunday,
    isSundayReady,
    sundayBriefTime: normalized,
    isDevelopment,
    weekStartIso: formatIso(mondayStart),
    weekEndIso: formatIso(sundayEnd),
    curStartIso: formatIso(curWindowStart),
    curEndIso: formatIso(metricAnchorEnd),
    prevStartIso: formatIso(prevWindowStart),
    prevEndIso: formatIso(prevWindowEnd),
  };
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("No JSON object found in AI response");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

async function buildAndSaveBrief(
  supabase: Awaited<ReturnType<typeof createClient>>,
  householdId: string,
  window: ReturnType<typeof getTargetWeekWindow>
): Promise<{ brief: WeeklyHouseholdBrief | null; error?: string }> {
  const [jarsRes, expensesRes, marketRes, shoppingRes] = await Promise.all([
    supabase.from("budget_jars").select("*").eq("household_id", householdId),
    supabase
      .from("expenses")
      .select("*")
      .eq("household_id", householdId)
      .eq("is_private", false)
      .gte("expense_date", window.prevStartIso)
      .lte("expense_date", window.curEndIso),
    supabase
      .from("market_requests")
      .select("*, market_request_items(*)")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("shopping_list")
      .select("*")
      .eq("household_id", householdId),
  ]);

  const jars = (jarsRes.data as BudgetJar[]) || [];
  const expenses = (expensesRes.data as Expense[]) || [];
  const marketRequests = (marketRes.data as MarketRequest[]) || [];
  const shoppingItems = (shoppingRes.data as ShoppingItem[]) || [];

  const jarMap = new Map(jars.map((j) => [j.id, j.name]));

  const curExpenses = expenses.filter(
    (e) =>
      e.expense_date >= window.curStartIso && e.expense_date <= window.curEndIso
  );
  const prevExpenses = expenses.filter(
    (e) =>
      e.expense_date >= window.prevStartIso &&
      e.expense_date <= window.prevEndIso
  );

  const totalSpent = Math.round(
    curExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );
  const previousWeekSpent = Math.round(
    prevExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );

  const percentChange =
    previousWeekSpent > 0
      ? Math.round(((totalSpent - previousWeekSpent) / previousWeekSpent) * 100)
      : totalSpent > 0
        ? 100
        : 0;

  // Per-category spending drift (Cur 7 days vs Prior 7 days)
  const categoryStats = new Map<string, { cur: number; prev: number }>();
  for (const exp of curExpenses) {
    const catName = (exp.jar_id && jarMap.get(exp.jar_id)) || exp.category || "Others";
    const entry = categoryStats.get(catName) || { cur: 0, prev: 0 };
    entry.cur += Number(exp.amount || 0);
    categoryStats.set(catName, entry);
  }
  for (const exp of prevExpenses) {
    const catName = (exp.jar_id && jarMap.get(exp.jar_id)) || exp.category || "Others";
    const entry = categoryStats.get(catName) || { cur: 0, prev: 0 };
    entry.prev += Number(exp.amount || 0);
    categoryStats.set(catName, entry);
  }

  let driftCategory = "Groceries";
  let driftCur = 0;
  let driftPrev = 0;
  let maxAbsDelta = -1;

  for (const [cat, stats] of categoryStats.entries()) {
    const absDelta = Math.abs(stats.cur - stats.prev);
    if (absDelta > maxAbsDelta) {
      maxAbsDelta = absDelta;
      driftCategory = cat;
      driftCur = Math.round(stats.cur);
      driftPrev = Math.round(stats.prev);
    }
  }

  const driftDeltaPct =
    driftPrev > 0
      ? Math.round(((driftCur - driftPrev) / driftPrev) * 100)
      : driftCur > 0
        ? 100
        : 0;

  // Errands & Bring Home Snapshot
  const curWindowStartTs = new Date(`${window.curStartIso}T00:00:00`).getTime();
  const completedMarketRequests = marketRequests.filter((r) => {
    if (r.status !== "completed") return false;
    const completedAt = new Date(r.completed_at || r.created_at).getTime();
    return Number.isNaN(completedAt) || completedAt >= curWindowStartTs;
  });
  const checkedShoppingInWindow = shoppingItems.filter((item) => {
    if (!item.is_checked) return false;
    const checkedAt = new Date(item.checked_at || item.created_at).getTime();
    return Number.isNaN(checkedAt) || checkedAt >= curWindowStartTs;
  });

  const openMarketItems = marketRequests
    .filter((r) => r.status !== "completed")
    .flatMap((r) =>
      (r.market_request_items || [])
        .filter((it) => !it.is_bought)
        .map((it) => `${it.item_name} (${it.quantity_label})`)
    );
  const uncheckedShoppingNames = shoppingItems
    .filter((i) => !i.is_checked)
    .map((i) => i.item_name);

  const pendingLabels = Array.from(
    new Set([...openMarketItems, ...uncheckedShoppingNames])
  );

  const completedCount =
    completedMarketRequests.length + checkedShoppingInWindow.length;
  const pendingCount = pendingLabels.length;
  const topPendingItems = pendingLabels.slice(0, 3);

  // Warm deterministic defaults (used if no AI key or AI call fails)
  const fallbackHeadline =
    totalSpent === 0
      ? "A quiet spending week at home with zero shared expenses logged."
      : percentChange <= -5
        ? `Your family spent ${formatInr(totalSpent)} this week - ${Math.abs(
          percentChange
        )}% lighter than last week.`
        : percentChange >= 5
          ? `Your household spent ${formatInr(totalSpent)} over the last 7 days, slightly above last week's pace.`
          : `Steady week! Your family spent ${formatInr(
            totalSpent
          )}, staying very close to last week's rhythm.`;

  const fallbackDriftInsight =
    driftCur === 0 && driftPrev === 0
      ? "No category spikes showed up over the past two weeks."
      : driftDeltaPct > 0
        ? `${driftCategory} saw the biggest shift at ${formatInr(
          driftCur
        )} (${driftDeltaPct}% more than the prior week).`
        : `${driftCategory} came down nicely to ${formatInr(
          driftCur
        )} (${Math.abs(driftDeltaPct)}% lower than last week).`;

  const fallbackTip =
    pendingCount > 0
      ? `Tick off your ${pendingCount} pending ${pendingCount === 1 ? "item" : "items"
      } (${topPendingItems[0]}) in one combined trip to avoid extra rush buys.`
      : driftDeltaPct > 15 && driftCur > 0
        ? `Try keeping a quick check on ${driftCategory} early this week so it stays comfortable within your monthly plan.`
        : `Log cash and UPI spends as you go this week to keep your Sunday brief crisp and effortless.`;

  let headline = fallbackHeadline;
  let driftInsight = fallbackDriftInsight;
  let actionableTip = fallbackTip;

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey || openaiKey) {
    const promptData = {
      week_start_date: window.weekStartIso,
      week_end_date: window.weekEndIso,
      total_spent_inr: totalSpent,
      previous_week_spent_inr: previousWeekSpent,
      percent_change: percentChange,
      top_spending_drift: {
        category: driftCategory,
        current_week_inr: driftCur,
        previous_week_inr: driftPrev,
        delta_percent: driftDeltaPct,
      },
      errands: {
        completed_count: completedCount,
        pending_count: pendingCount,
        pending_items_preview: topPendingItems,
      },
    };

    const prompt = `You are Spendli's calm, encouraging Sunday evening household assistant speaking to a busy family/homemaker.
Summarize the household's past 7 days in under a 60-second read. Keep the tone warm, supportive, and practical (never scolding or judgmental). Use ₹ currency where helpful and simple everyday English.

Data:
${JSON.stringify(promptData)}

Return ONLY valid JSON with these exact 3 string keys:
{
  "headline": "1 warm, clear sentence summarizing the week's spending rhythm.",
  "top_drift_insight": "1 plain-language sentence explaining the biggest category shift (${driftCategory}).",
  "actionable_tip": "1 realistic, encouraging, concrete tip for the upcoming 7 days (mentioning pending errands if helpful)."
}`;

    try {
      let rawText = "";
      if (geminiKey) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const geminiModel =
          process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
        const aiRes = await ai.models.generateContent({
          model: geminiModel,
          contents: prompt,
        });
        rawText = (aiRes.text || "").trim();
      } else if (openaiKey) {
        const baseUrl = (
          process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"
        ).replace(/\/$/, "");
        const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          rawText = (json.choices?.[0]?.message?.content || "").trim();
        }
      }

      if (rawText) {
        const parsed = parseJsonObject(rawText);
        if (typeof parsed.headline === "string" && parsed.headline.trim()) {
          headline = parsed.headline.trim();
        }
        if (
          typeof parsed.top_drift_insight === "string" &&
          parsed.top_drift_insight.trim()
        ) {
          driftInsight = parsed.top_drift_insight.trim();
        }
        if (
          typeof parsed.actionable_tip === "string" &&
          parsed.actionable_tip.trim()
        ) {
          actionableTip = parsed.actionable_tip.trim();
        }
      }
    } catch (aiErr) {
      console.warn("weekly brief AI fallback triggered:", aiErr);
    }
  }

  const summaryPayload: WeeklyBriefSummaryPayload = {
    total_spent: totalSpent,
    previous_week_spent: previousWeekSpent,
    percent_change: percentChange,
    top_spending_drift: {
      category: driftCategory,
      amount: driftCur,
      delta_percent: driftDeltaPct,
      insight: driftInsight,
    },
    errands_snapshot: {
      completed_count: completedCount,
      pending_count: pendingCount,
      top_pending_items: topPendingItems,
    },
    actionable_tip: actionableTip,
    headline,
  };

  const { data: upserted, error: upsertErr } = await supabase
    .from("weekly_household_briefs")
    .upsert(
      {
        household_id: householdId,
        week_start_date: window.weekStartIso,
        week_end_date: window.weekEndIso,
        summary_payload: summaryPayload,
        is_dismissed: false,
      },
      { onConflict: "household_id,week_start_date" }
    )
    .select("*")
    .single();

  if (upsertErr) {
    // Allow non-blocking preview if migration 010 hasn't been executed yet
    if (upsertErr.code === "42P01" || /does not exist/i.test(upsertErr.message)) {
      return {
        brief: {
          id: `preview-${window.weekStartIso}`,
          household_id: householdId,
          week_start_date: window.weekStartIso,
          week_end_date: window.weekEndIso,
          summary_payload: summaryPayload,
          is_dismissed: false,
          created_at: new Date().toISOString(),
        },
      };
    }
    return { brief: null, error: upsertErr.message };
  }

  return { brief: upserted as WeeklyHouseholdBrief };
}

export async function GET(request: NextRequest) {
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
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    const householdId = (profileRow as { household_id?: string | null } | null)
      ?.household_id;
    const savedProfileTime = (
      profileRow as { sunday_brief_time?: string | null } | null
    )?.sunday_brief_time;
    if (!householdId) {
      return NextResponse.json({
        currentBrief: null,
        pastBriefs: [],
        autoEligible: false,
      });
    }

    const tzParam = request.nextUrl.searchParams.get("tzOffset");
    const briefTimeParam = request.nextUrl.searchParams.get("briefTime");
    const tzOffsetMinutes = tzParam !== null ? Number(tzParam) : null;
    const localNow = getLocalNow(tzOffsetMinutes);
    const effectiveBriefTime = savedProfileTime || briefTimeParam || "17:00";
    const window = getTargetWeekWindow(localNow, false, effectiveBriefTime);

    const { data: briefsData, error: briefsErr } = await supabase
      .from("weekly_household_briefs")
      .select("*")
      .eq("household_id", householdId)
      .order("week_start_date", { ascending: false })
      .limit(16);

    if (briefsErr) {
      // Gracefully generate a live read-only preview if migration 010 isn't applied yet
      let fallbackBrief: WeeklyHouseholdBrief | null = null;
      if (window.autoEligible) {
        const { brief } = await buildAndSaveBrief(supabase, householdId, window);
        fallbackBrief = brief;
      }
      return NextResponse.json({
        currentBrief: fallbackBrief,
        pastBriefs: fallbackBrief ? [fallbackBrief] : [],
        autoEligible: window.autoEligible,
        isSunday: window.isSunday,
        isSundayReady: window.isSundayReady,
        sundayBriefTime: window.sundayBriefTime,
        isDevelopment: window.isDevelopment,
        migrationNeeded: briefsErr.code === "42P01",
      });
    }

    let allBriefs = (briefsData as WeeklyHouseholdBrief[]) || [];
    let currentBrief =
      allBriefs.find((b) => b.week_start_date === window.weekStartIso) || null;

    if (!currentBrief && window.autoEligible) {
      const { brief } = await buildAndSaveBrief(supabase, householdId, window);
      if (brief) {
        currentBrief = brief;
        allBriefs = [
          brief,
          ...allBriefs.filter((b) => b.week_start_date !== brief.week_start_date),
        ];
      }
    }

    return NextResponse.json({
      currentBrief,
      pastBriefs: allBriefs,
      autoEligible: window.autoEligible,
      isSunday: window.isSunday,
      isSundayReady: window.isSundayReady,
      sundayBriefTime: window.sundayBriefTime,
      isDevelopment: window.isDevelopment,
      targetWeek: {
        week_start_date: window.weekStartIso,
        week_end_date: window.weekEndIso,
      },
    });
  } catch (err) {
    console.error("GET /api/brief/weekly error:", err);
    return NextResponse.json(
      { error: "Could not load weekly brief." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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
      return NextResponse.json(
        { error: "Please join or create a family home first." },
        { status: 400 }
      );
    }

    let tzOffsetMinutes: number | null = null;
    try {
      const body = (await request.json()) as { tzOffsetMinutes?: number };
      if (typeof body?.tzOffsetMinutes === "number") {
        tzOffsetMinutes = body.tzOffsetMinutes;
      }
    } catch {
      // Allow empty POST body
    }

    const localNow = getLocalNow(tzOffsetMinutes);
    const window = getTargetWeekWindow(localNow, true);

    const { brief, error } = await buildAndSaveBrief(
      supabase,
      householdId,
      window
    );

    if (error || !brief) {
      return NextResponse.json(
        {
          error:
            error ||
            "Could not save weekly brief. Ensure SQL migration 010_add_weekly_household_briefs.sql has been executed.",
        },
        { status: 500 }
      );
    }

    const { data: briefsData } = await supabase
      .from("weekly_household_briefs")
      .select("*")
      .eq("household_id", householdId)
      .order("week_start_date", { ascending: false })
      .limit(16);

    return NextResponse.json({
      currentBrief: brief,
      pastBriefs: (briefsData as WeeklyHouseholdBrief[]) || [brief],
    });
  } catch (err) {
    console.error("POST /api/brief/weekly error:", err);
    return NextResponse.json(
      { error: "Could not generate weekly brief right now." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = (await request.json()) as {
      briefId?: string;
      is_dismissed?: boolean;
    };
    if (!body.briefId) {
      return NextResponse.json({ error: "Missing briefId." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("weekly_household_briefs")
      .update({ is_dismissed: Boolean(body.is_dismissed) })
      .eq("id", body.briefId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ brief: data as WeeklyHouseholdBrief });
  } catch (err) {
    console.error("PATCH /api/brief/weekly error:", err);
    return NextResponse.json(
      { error: "Could not update weekly brief." },
      { status: 500 }
    );
  }
}
