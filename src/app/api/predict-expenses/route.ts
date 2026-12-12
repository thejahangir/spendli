import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

interface ExpenseInput {
  amount: number;
  category: string;
  note: string | null;
  expense_date: string;
  is_recurring: boolean;
  jar_id: string | null;
}

interface JarInput {
  id: string;
  name: string;
}

interface PredictedItem {
  title: string;
  predicted_amount: number;
  category: string;
  jar_id: string | null;
  expected_date: string;
}

function getTargetDateInCurrentMonth(dayOfMonth: number): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const maxDay = new Date(year, month + 1, 0).getDate();
  const clamped = Math.min(Math.max(dayOfMonth, 1), maxDay);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(
    clamped
  ).padStart(2, "0")}`;
}

function matchJarId(
  category: string,
  title: string,
  jars: JarInput[]
): string | null {
  if (!jars.length) return null;
  const hay = `${category} ${title}`.toLowerCase();
  const exact = jars.find(
    (j) =>
      hay.includes(j.name.toLowerCase()) || j.name.toLowerCase().includes(hay)
  );
  if (exact) return exact.id;

  if (/milk|grocer|ration|veg/.test(hay)) {
    return jars.find((j) => /kitchen|grocer/i.test(j.name))?.id || jars[0].id;
  }
  if (/rent|electric|water|gas|wifi|bill|phone/.test(hay)) {
    return jars.find((j) => /bill|rent/i.test(j.name))?.id || jars[0].id;
  }
  if (/maid|cook|help|clean/.test(hay)) {
    return jars.find((j) => /help|daily/i.test(j.name))?.id || jars[0].id;
  }
  if (/school|kid|tuition/.test(hay)) {
    return jars.find((j) => /kid|school/i.test(j.name))?.id || jars[0].id;
  }
  if (/med|doctor|health/.test(hay)) {
    return jars.find((j) => /medical/i.test(j.name))?.id || jars[0].id;
  }
  return jars[0].id;
}

function buildSmartPatternPredictions(
  recentExpenses: ExpenseInput[],
  jars: JarInput[]
): PredictedItem[] {
  if (recentExpenses.length === 0) {
    return [
      {
        title: "Milk Bill",
        predicted_amount: 1800,
        category: "Milk",
        jar_id: matchJarId("Milk", "Milk Bill", jars),
        expected_date: getTargetDateInCurrentMonth(5),
      },
      {
        title: "Electricity Bill",
        predicted_amount: 2400,
        category: "Electricity",
        jar_id: matchJarId("Electricity", "Electricity Bill", jars),
        expected_date: getTargetDateInCurrentMonth(10),
      },
      {
        title: "Home Help",
        predicted_amount: 3000,
        category: "Home Help",
        jar_id: matchJarId("Home Help", "Home Help", jars),
        expected_date: getTargetDateInCurrentMonth(3),
      },
      {
        title: "Monthly Groceries & Ration",
        predicted_amount: 5500,
        category: "Groceries",
        jar_id: matchJarId("Groceries", "Monthly Groceries", jars),
        expected_date: getTargetDateInCurrentMonth(7),
      },
      {
        title: "Cooking Gas / Cylinder",
        predicted_amount: 1050,
        category: "Bills & Rent",
        jar_id: matchJarId("Bills & Rent", "Cooking Gas", jars),
        expected_date: getTargetDateInCurrentMonth(15),
      },
    ];
  }

  // Group by category + recurring priority
  const grouped = new Map<
    string,
    {
      total: number;
      count: number;
      recurring: boolean;
      daySum: number;
      jarId: string | null;
      sampleNote: string | null;
    }
  >();

  for (const exp of recentExpenses) {
    const key = exp.category || "Other";
    const parsed = new Date(`${exp.expense_date}T00:00:00`);
    const day = Number.isNaN(parsed.getTime()) ? 10 : parsed.getDate();
    const existing = grouped.get(key) || {
      total: 0,
      count: 0,
      recurring: false,
      daySum: 0,
      jarId: exp.jar_id,
      sampleNote: exp.note,
    };
    existing.total += Number(exp.amount) || 0;
    existing.count += 1;
    existing.recurring = existing.recurring || Boolean(exp.is_recurring);
    existing.daySum += day;
    if (!existing.jarId && exp.jar_id) existing.jarId = exp.jar_id;
    if (!existing.sampleNote && exp.note) existing.sampleNote = exp.note;
    grouped.set(key, existing);
  }

  const items: PredictedItem[] = [];
  for (const [category, info] of grouped.entries()) {
    if (!info.recurring && info.count < 2 && info.total < 800) continue;
    const avgAmount = Math.round(info.total / (info.recurring ? info.count : 1));
    const expectedDay = Math.round(info.daySum / info.count);
    const title = info.sampleNote
      ? `${category} (${info.sampleNote.slice(0, 28)})`
      : `${category} Expected`;
    items.push({
      title,
      predicted_amount: Math.max(100, avgAmount),
      category,
      jar_id: info.jarId || matchJarId(category, title, jars),
      expected_date: getTargetDateInCurrentMonth(expectedDay),
    });
  }

  if (items.length === 0) {
    return buildSmartPatternPredictions([], jars);
  }

  return items.slice(0, 8);
}

function parseArrayJson(raw: string): Array<Record<string, unknown>> {
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1) {
    throw new Error("No JSON array found in AI response");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Array<
    Record<string, unknown>
  >;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      recentExpenses?: ExpenseInput[];
      jars?: JarInput[];
    };

    const recentExpenses = Array.isArray(body.recentExpenses)
      ? body.recentExpenses
      : [];
    const jars = Array.isArray(body.jars) ? body.jars : [];

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();

    if ((geminiKey || openaiKey) && recentExpenses.length > 0) {
      const prompt = `You are Spendli's friendly household planner. Analyze the family's recent expenses and generate 4 to 7 expected bills or regular household expenses for the current month (${currentMonth}).
Use simple everyday titles like "Milk Bill", "Electricity Bill", "Home Help", "Monthly Groceries", "School Bus Fee".
Available Budget Jars: ${JSON.stringify(jars.map((j) => j.name))}
Recent Expenses: ${JSON.stringify(recentExpenses.slice(0, 60))}

Return ONLY a valid JSON array of objects, each with:
- "title": string (plain English, max 4 words)
- "predicted_amount": number (rounded whole number)
- "category": string (short label like "Milk", "Electricity", "Groceries", "Home Help", "Rent", "Medical", "Kids")
- "expected_date": string ("${currentMonth}-DD")`;

      try {
        let rawText = "";
        if (geminiKey) {
          const ai = new GoogleGenAI({ apiKey: geminiKey });
          const geminiModel =
            process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
          const response = await ai.models.generateContent({
            model: geminiModel,
            contents: prompt,
          });
          rawText = response.text || "[]";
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
            rawText = payload.choices?.[0]?.message?.content || "[]";
          }
        }

        const parsed = parseArrayJson(rawText);
        if (parsed.length > 0) {
          const suggestions: PredictedItem[] = parsed.slice(0, 8).map((item) => {
            const title = String(item.title || "Monthly Bill");
            const category = String(item.category || "Other");
            const expectedDate =
              typeof item.expected_date === "string" &&
              /^\d{4}-\d{2}-\d{2}$/.test(item.expected_date)
                ? item.expected_date
                : getTargetDateInCurrentMonth(10);
            return {
              title,
              predicted_amount: Math.max(
                50,
                Math.round(Number(item.predicted_amount) || 500)
              ),
              category,
              jar_id: matchJarId(category, title, jars),
              expected_date: expectedDate,
            };
          });

          return NextResponse.json({
            suggestions,
            source: geminiKey ? "gemini" : "openai",
          });
        }
      } catch (aiErr) {
        console.warn("AI prediction fallback triggered:", aiErr);
      }
    }

    const suggestions = buildSmartPatternPredictions(recentExpenses, jars);
    return NextResponse.json({
      suggestions,
      source: "smart-pattern",
    });
  } catch (error) {
    console.error("predict-expenses error:", error);
    return NextResponse.json(
      { error: "Could not build this month's checklist right now." },
      { status: 500 }
    );
  }
}
