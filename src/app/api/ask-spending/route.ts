import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import type { BudgetJar, Expense, GoalJar, Household } from "@/types/database";

function formatInr(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

function getMonthPrefix(offsetMonths: number): string {
  const d = new Date();
  const target = new Date(d.getFullYear(), d.getMonth() + offsetMonths, 1);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
}

function buildDeterministicAnswer(
  question: string,
  expenses: Expense[],
  jars: BudgetJar[],
  goalJars: GoalJar[],
  household: Household | null
): { answer: string; matchedExpenses: Expense[] } {
  const q = question.toLowerCase();
  const jarMap = new Map(jars.map((j) => [j.id, j.name]));

  const currentMonth = getMonthPrefix(0);
  const lastMonth = getMonthPrefix(-1);
  const currentYear = String(new Date().getFullYear());

  // 1. "How much did we spend on medical this year?" or category-year query
  if (/medical|medicine|doctor|health/.test(q)) {
    const matched = expenses.filter((e) => {
      const jarName = e.jar_id ? jarMap.get(e.jar_id) || "" : "";
      const hay = `${e.category} ${e.note || ""} ${jarName}`.toLowerCase();
      return (
        e.expense_date.startsWith(currentYear) &&
        /(med|doctor|clinic|health|pharma|hospital|tablet)/.test(hay)
      );
    });
    const total = matched.reduce((s, e) => s + Number(e.amount || 0), 0);
    const answer =
      matched.length > 0
        ? `Your family spent ${formatInr(total)} on medical and medicines across ${matched.length} ${
            matched.length === 1 ? "visit" : "visits"
          } in ${currentYear}. You can see every matching medical entry right below.`
        : `Great news — no medical expenses were logged in ${currentYear} so far. Everything in your medical budget is untouched.`;
    return { answer, matchedExpenses: matched.slice(0, 6) };
  }

  // 2. "Why was this month higher than last month?"
  if (/higher|compare|last month|more than/.test(q)) {
    const thisExp = expenses.filter(
      (e) => !e.is_private && e.expense_date.startsWith(currentMonth)
    );
    const prevExp = expenses.filter(
      (e) => !e.is_private && e.expense_date.startsWith(lastMonth)
    );
    const thisTotal = thisExp.reduce((s, e) => s + Number(e.amount || 0), 0);
    const prevTotal = prevExp.reduce((s, e) => s + Number(e.amount || 0), 0);

    const byCategory = new Map<string, { cur: number; prev: number }>();
    for (const e of thisExp) {
      const label = (e.jar_id && jarMap.get(e.jar_id)) || e.category || "Others";
      const cur = byCategory.get(label) || { cur: 0, prev: 0 };
      cur.cur += Number(e.amount || 0);
      byCategory.set(label, cur);
    }
    for (const e of prevExp) {
      const label = (e.jar_id && jarMap.get(e.jar_id)) || e.category || "Others";
      const cur = byCategory.get(label) || { cur: 0, prev: 0 };
      cur.prev += Number(e.amount || 0);
      byCategory.set(label, cur);
    }

    let topDriver = "everyday spending";
    let topDiff = 0;
    for (const [cat, vals] of byCategory.entries()) {
      const diff = vals.cur - vals.prev;
      if (diff > topDiff) {
        topDiff = diff;
        topDriver = cat;
      }
    }

    const answer =
      thisTotal > prevTotal
        ? `This month is ${formatInr(thisTotal - prevTotal)} higher than last month (${formatInr(
            thisTotal
          )} vs ${formatInr(prevTotal)}), mostly because ${topDriver} went up by ${formatInr(
            topDiff
          )}. The biggest entries from this month are shown below.`
        : `Good news — this month (${formatInr(thisTotal)}) is actually ${formatInr(
            prevTotal - thisTotal
          )} lower than last month (${formatInr(prevTotal)}). Your biggest recent spends are listed below.`;

    const sortedTop = [...thisExp]
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 6);
    return { answer, matchedExpenses: sortedTop };
  }

  // 3. "Which grocery items cost us the most?"
  if (/grocer|kitchen|cost.*most|expensive|top item/.test(q)) {
    const groceryMatched = expenses
      .filter((e) => {
        const jarName = e.jar_id ? jarMap.get(e.jar_id) || "" : "";
        const hay = `${e.category} ${e.note || ""} ${jarName}`.toLowerCase();
        return /(grocer|kitchen|milk|veg|fruit|oil|rice|atta|ration)/.test(hay);
      })
      .sort((a, b) => Number(b.amount) - Number(a.amount));

    const topOne = groceryMatched[0];
    const totalGroceries = groceryMatched
      .filter((e) => e.expense_date.startsWith(currentMonth))
      .reduce((s, e) => s + Number(e.amount || 0), 0);

    const answer = topOne
      ? `Your biggest grocery bill was ${formatInr(Number(topOne.amount))} for ${
          topOne.note || topOne.category
        }, with ${formatInr(totalGroceries)} spent on groceries this month. Here are your highest grocery spends below.`
      : `No grocery purchases have been logged yet. Once you add groceries or bring items home, the costliest ones will appear here.`;
    return { answer, matchedExpenses: groceryMatched.slice(0, 6) };
  }

  // 4. "How much did we save in the last 3 months?"
  if (/save|saved|savings|3 month/.test(q)) {
    const budget = Number(household?.monthly_budget_limit || 0);
    const months = [getMonthPrefix(0), getMonthPrefix(-1), getMonthPrefix(-2)];
    let budgetLeftoverSum = 0;
    for (const m of months) {
      const mSpend = expenses
        .filter((e) => !e.is_private && e.expense_date.startsWith(m))
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      if (mSpend > 0 && budget > mSpend) {
        budgetLeftoverSum += budget - mSpend;
      }
    }
    const rainyDay = Number(household?.rainy_day_savings || 0);
    const goalSaved = goalJars.reduce((s, g) => s + Number(g.saved_amount || 0), 0);
    const totalSaved = rainyDay + goalSaved + budgetLeftoverSum;

    const answer = `Over the last 3 months, your family has built up ${formatInr(
      totalSaved
    )} in savings (${formatInr(rainyDay)} in Emergency Savings, ${formatInr(
      goalSaved
    )} in Goal Jars, and ${formatInr(
      budgetLeftoverSum
    )} saved under monthly budgets). Your latest expenses are shown below for reference.`;
    return { answer, matchedExpenses: expenses.slice(0, 4) };
  }

  // 5. General keyword matching fallback
  const keywords = q
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !["how", "much", "did", "spend", "what", "why", "was", "the", "for", "this", "last", "month", "year", "with", "our"].includes(w));

  const matched =
    keywords.length > 0
      ? expenses.filter((e) => {
          const jarName = e.jar_id ? jarMap.get(e.jar_id) || "" : "";
          const hay = `${e.category} ${e.note || ""} ${jarName}`.toLowerCase();
          return keywords.some((kw) => hay.includes(kw));
        })
      : expenses.filter((e) => e.expense_date.startsWith(currentMonth));

  const sumMatched = matched.reduce((s, e) => s + Number(e.amount || 0), 0);
  const answer =
    matched.length > 0
      ? `We found ${matched.length} matching ${
          matched.length === 1 ? "spend" : "spends"
        } totaling ${formatInr(sumMatched)}. Check the matching entries listed below.`
      : `We couldn't find expenses matching that exact question yet. Try one of the quick questions above or add a few more spends.`;

  return { answer, matchedExpenses: matched.slice(0, 6) };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { question?: string };
    const question = (body.question || "").trim();

    if (!question) {
      return NextResponse.json(
        { error: "Please pick or type a question first." },
        { status: 400 }
      );
    }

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
      return NextResponse.json({
        answer: "Join or create your family home first to explore your spending.",
        matchedExpenses: [],
      });
    }

    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const oneYearIso = oneYearAgo.toISOString().slice(0, 10);

    const [householdRes, jarsRes, goalJarsRes, expensesRes] = await Promise.all([
      supabase.from("households").select("*").eq("id", householdId).maybeSingle(),
      supabase.from("budget_jars").select("*").eq("household_id", householdId),
      supabase.from("goal_jars").select("*").eq("household_id", householdId),
      supabase
        .from("expenses")
        .select("*")
        .eq("household_id", householdId)
        .gte("expense_date", oneYearIso)
        .order("expense_date", { ascending: false })
        .limit(350),
    ]);

    const household = (householdRes.data as Household) || null;
    const jars = (jarsRes.data as BudgetJar[]) || [];
    const goalJars = (goalJarsRes.data as GoalJar[]) || [];
    const expenses = (expensesRes.data as Expense[]) || [];

    const fallback = buildDeterministicAnswer(
      question,
      expenses,
      jars,
      goalJars,
      household
    );

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey || openaiKey) {
      const compactSummary = {
        monthly_budget_limit: household?.monthly_budget_limit || 0,
        rainy_day_savings: household?.rainy_day_savings || 0,
        goal_jars: goalJars.map((g) => ({
          title: g.title,
          saved: g.saved_amount,
          target: g.target_amount,
        })),
        deterministic_fact_summary: fallback.answer,
        matching_expenses_sample: fallback.matchedExpenses.slice(0, 6).map((e) => ({
          amount: e.amount,
          category: e.category,
          note: e.note,
          date: e.expense_date,
        })),
      };

      const prompt = `You are Spendli's warm, friendly family money helper speaking to a non-tech-savvy homemaker.
Answer the user's question in EXACTLY 2 short, warm, plain-English sentences using ₹ currency where helpful. Do not use accounting jargon or markdown formatting.
Base your numbers strictly on this verified household data:
${JSON.stringify(compactSummary)}

Question: "${question}"`;

      try {
        let aiText = "";
        if (geminiKey) {
          const ai = new GoogleGenAI({ apiKey: geminiKey });
          const geminiModel =
            process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
          const res = await ai.models.generateContent({
            model: geminiModel,
            contents: prompt,
          });
          aiText = (res.text || "").trim();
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
              temperature: 0.2,
              messages: [{ role: "user", content: prompt }],
            }),
          });
          if (res.ok) {
            const payload = (await res.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            aiText = (payload.choices?.[0]?.message?.content || "").trim();
          }
        }

        if (aiText) {
          return NextResponse.json({
            answer: aiText,
            matchedExpenses: fallback.matchedExpenses,
            source: geminiKey ? "gemini" : "openai",
          });
        }
      } catch (aiErr) {
        console.warn("ask-spending AI fallback triggered:", aiErr);
      }
    }

    return NextResponse.json({
      answer: fallback.answer,
      matchedExpenses: fallback.matchedExpenses,
      source: "local-smart",
    });
  } catch (error) {
    console.error("ask-spending error:", error);
    return NextResponse.json(
      { error: "Could not answer right now. Please try again." },
      { status: 500 }
    );
  }
}
