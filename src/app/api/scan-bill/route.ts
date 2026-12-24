import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { SPEND_CATEGORIES } from "@/lib/spend-categories";
import { countEvent } from "@/lib/count-event";
import { createClient } from "@/lib/supabase/server";
import { getTodayIso } from "@/lib/utils";

interface JarInput {
  id: string;
  name: string;
}

interface ScannedBillResult {
  amount: number;
  expense_date: string;
  category: string;
  suggested_jar_id: string | null;
  suggested_jar_name: string;
  note: string;
  confidence: "high" | "medium" | "low";
  /** Only for a screenshot of a phone payment: what became of the money */
  payment: "done" | "failed" | "waiting" | "received" | null;
  source: "gemini" | "openai" | "demo";
  message?: string;
}

function matchJar(
  suggestedName: string | undefined,
  category: string | undefined,
  jars: JarInput[]
): JarInput | null {
  if (!jars.length) return null;
  const haystacks = [suggestedName || "", category || ""].map((s) =>
    s.toLowerCase().trim()
  );

  for (const h of haystacks) {
    if (!h) continue;
    const exact = jars.find((j) => j.name.toLowerCase() === h);
    if (exact) return exact;
    const partial = jars.find(
      (j) =>
        j.name.toLowerCase().includes(h) || h.includes(j.name.toLowerCase())
    );
    if (partial) return partial;
  }

  const combined = haystacks.join(" ");
  if (/(milk|grocer|veg|fruit|kirana|food|ration|kitchen|bakery)/.test(combined)) {
    return (
      jars.find((j) => /kitchen|grocer|food/i.test(j.name)) || jars[0]
    );
  }
  if (/rent/.test(combined)) {
    return jars.find((j) => /rent/i.test(j.name)) || jars[0];
  }
  if (/(electric|water|gas|wifi|internet|bill|recharge)/.test(combined)) {
    return jars.find((j) => /bill/i.test(j.name)) || jars[0];
  }
  if (/(school|kid|tuition|book|uniform|fee)/.test(combined)) {
    return jars.find((j) => /school|kid/i.test(j.name)) || jars[0];
  }
  if (/(maid|cook|help|driver|clean|iron)/.test(combined)) {
    return jars.find((j) => /maid|help|daily/i.test(j.name)) || jars[0];
  }
  if (/(med|pharma|doctor|clinic|hospital|lab|tablet)/.test(combined)) {
    return jars.find((j) => /medical|health/i.test(j.name)) || jars[0];
  }

  return jars[0];
}

function sanitizeJsonResponse(raw: string): Record<string, unknown> {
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

const PAYMENT_STATES = ["done", "failed", "waiting", "received"] as const;

function toResult(
  parsed: Record<string, unknown>,
  source: ScannedBillResult["source"],
  jars: JarInput[],
  today: string
): ScannedBillResult {
  const matched = matchJar(
    String(parsed.suggested_jar_name || ""),
    String(parsed.category || ""),
    jars
  );
  return {
    amount: Math.max(0, Number(parsed.amount) || 0),
    expense_date:
      typeof parsed.expense_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.expense_date)
        ? parsed.expense_date
        : today,
    category: String(parsed.category || "Groceries"),
    suggested_jar_id: matched?.id || null,
    suggested_jar_name:
      matched?.name || String(parsed.suggested_jar_name || "Kitchen & Groceries"),
    note: String(parsed.note || "Scanned bill"),
    confidence:
      parsed.confidence === "high" ||
      parsed.confidence === "medium" ||
      parsed.confidence === "low"
        ? parsed.confidence
        : "medium",
    payment:
      parsed.kind === "payment"
        ? PAYMENT_STATES.find((p) => p === parsed.payment_status) ?? "done"
        : null,
    source,
  };
}

export async function POST(request: NextRequest) {
  try {
    // Reading a photo costs money, so it is only for people who are logged in
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }

    let base64Data = "";
    let mimeType = "image/jpeg";
    let jars: JarInput[] = [];

    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const jarsRaw = formData.get("jars");

      if (typeof jarsRaw === "string" && jarsRaw.trim()) {
        try {
          jars = JSON.parse(jarsRaw) as JarInput[];
        } catch {
          jars = [];
        }
      }

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Please attach a photo of your bill or receipt." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      base64Data = Buffer.from(arrayBuffer).toString("base64");
      mimeType = file.type || "image/jpeg";
    } else {
      const body = (await request.json()) as {
        imageBase64?: string;
        mimeType?: string;
        jars?: JarInput[];
      };
      if (!body.imageBase64) {
        return NextResponse.json(
          { error: "Please provide a receipt image to scan." },
          { status: 400 }
        );
      }
      base64Data = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      mimeType = body.mimeType || "image/jpeg";
      jars = Array.isArray(body.jars) ? body.jars : [];
    }

    const jarNames =
      jars.length > 0
        ? jars.map((j) => j.name).join(", ")
        : "Kitchen & Groceries, Bills & Rent, Kids & School, Home Help & Daily, Medical, Personal Allowance";

    const today = getTodayIso();
    const prompt = `You are Spendli's friendly family receipt reader. Read this photo of a handwritten grocery slip, delivery card, or printed receipt. It can also be a screenshot of a phone payment (UPI apps like Google Pay, PhonePe, Paytm, BHIM, or a bank app).
Extract:
1. "amount": final total numeric amount (number only, no currency symbol).
2. "expense_date": date on the bill in YYYY-MM-DD format (if missing or unclear, use "${today}").
3. "category": exactly one of: ${SPEND_CATEGORIES.map((c) => `"${c.label}"`).join(", ")}. Milk and food items are "Groceries"; electricity, water, gas, phone and internet are "Bills"; petrol and taxis are "Travel".
4. "suggested_jar_name": pick the single closest Budget Jar from: [${jarNames}].
5. "note": very short plain description (max 5 words, e.g. "Fresh vegetables & milk" or "Apollo Pharmacy medicines").
   For a payment screenshot use the message typed with the payment if there is one, otherwise who was paid (e.g. "Sharma Stores"). Never write a UPI ID, phone number or account number here.
6. "confidence": "high", "medium", or "low".
7. "kind": "payment" for a screenshot of a phone payment, otherwise "bill".
8. "payment_status": for a payment screenshot "done", "failed", "waiting" (pending or processing), or "received" (money came in instead of going out). Otherwise "".

For a payment screenshot the amount is the one that was paid, not a balance, a reward or a cashback. The year can be missing in its date: then use the latest one that is not after ${today}. When only a person was paid and nothing says why, the category is "Others".

Return ONLY valid JSON with keys: amount, expense_date, category, suggested_jar_name, note, confidence, kind, payment_status.`;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey) {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const geminiModel =
        process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
      });

      const parsed = sanitizeJsonResponse(response.text || "{}");
      await countEvent(await createClient(), "bill_photo");
      return NextResponse.json(toResult(parsed, "gemini", jars, today));
    }

    if (openaiKey) {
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
          temperature: 0.1,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${mimeType};base64,${base64Data}`,
                  },
                },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`OpenAI-compatible request failed: ${errText}`);
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = payload.choices?.[0]?.message?.content || "{}";
      const parsed = sanitizeJsonResponse(rawText);
      await countEvent(await createClient(), "bill_photo");
      return NextResponse.json(toResult(parsed, "openai", jars, today));
    }

    // Friendly local fallback when GEMINI_API_KEY / OPENAI_API_KEY is not yet configured
    const fallbackJar = matchJar("Kitchen & Groceries", "Groceries", jars);
    const demoResult: ScannedBillResult = {
      amount: 485,
      expense_date: today,
      category: "Groceries",
      suggested_jar_id: fallbackJar?.id || null,
      suggested_jar_name: fallbackJar?.name || "Kitchen & Groceries",
      note: "Grocery slip (preview)",
      confidence: "medium",
      payment: null,
      source: "demo",
      message:
        "Add GEMINI_API_KEY in .env.local to read real handwritten and printed bills automatically. Showing a sample scan so you can test the flow.",
    };

    return NextResponse.json(demoResult);
  } catch (error) {
    console.error("scan-bill error:", error);
    await countEvent(await createClient(), "bill_photo_failed");
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not read the bill photo. Please enter the amount manually.",
      },
      { status: 500 }
    );
  }
}
