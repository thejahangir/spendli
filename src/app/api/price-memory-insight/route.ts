import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import {
  buildLocalPriceWhisper,
  buildLocalRateVerdict,
  groupPriceBookEntries,
} from "@/lib/price-memory-utils";
import type { PriceBookEntry } from "@/types/database";

async function generateWithAi(prompt: string): Promise<{
  text: string;
  source: "gemini" | "openai";
} | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const geminiModel =
        process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
      const res = await ai.models.generateContent({
        model: geminiModel,
        contents: prompt,
      });
      const text = (res.text || "").trim();
      if (text) return { text, source: "gemini" };
    } catch (err) {
      console.warn("price-memory-insight Gemini fallback triggered:", err);
    }
  }

  if (openaiKey) {
    try {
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
        const text = (payload.choices?.[0]?.message?.content || "").trim();
        if (text) return { text, source: "openai" };
      }
    } catch (err) {
      console.warn("price-memory-insight OpenAI fallback triggered:", err);
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: "whisper" | "check";
      question?: string;
      itemKey?: string;
    };

    const mode = body.mode === "check" ? "check" : "whisper";
    const question = (body.question || "").trim();
    const itemKey = (body.itemKey || "").trim();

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
        whisper: "Join or set up your household to unlock AI Price Memory.",
        source: "local-smart",
      });
    }

    const { data: entriesData } = await supabase
      .from("price_book_entries")
      .select("*")
      .eq("household_id", householdId)
      .order("recorded_date", { ascending: false })
      .limit(200);

    const entries = (entriesData as PriceBookEntry[]) || [];
    const summaries = groupPriceBookEntries(entries);

    if (summaries.length === 0) {
      return NextResponse.json({
        whisper: buildLocalPriceWhisper(summaries),
        verdict:
          "Add items with prices while logging spends or market runs so Spendli can remember your best local rates.",
        tone: "neutral",
        source: "local-smart",
      });
    }

    const compactBook = summaries.slice(0, 15).map((s) => ({
      item: s.itemName,
      unit: s.unitLabel,
      best_inr: s.bestPrice,
      latest_inr: s.latestPrice,
      avg_inr: s.avgPrice,
      max_inr: s.maxPrice,
      best_shop: s.bestStore,
      buys: s.count,
      trend: s.trend,
    }));

    if (mode === "whisper") {
      const fallbackWhisper = buildLocalPriceWhisper(summaries);
      const prompt = `You are Spendli's concise kitchen savings helper.
Look at this family's real Price Memory records (in ₹ INR) and write ONE ultra-concise, plain-English sentence (under 110 characters, no markdown, no quotes) highlighting the most useful deal, price swing, or pack-size observation for a homemaker shopping today.
Data: ${JSON.stringify(compactBook)}`;

      const ai = await generateWithAi(prompt);
      return NextResponse.json({
        whisper: ai?.text || fallbackWhisper,
        source: ai?.source || "local-smart",
      });
    }

    const targetSummary = itemKey
      ? summaries.find((s) => s.key === itemKey)
      : undefined;
    const effectiveQuery =
      question || (targetSummary ? `${targetSummary.itemName}` : "");
    const localVerdict = buildLocalRateVerdict(summaries, effectiveQuery);

    const prompt = `You are Spendli's warm, practical household shopping helper speaking to a homemaker.
Compare the user's question or selected item against their verified household Price Memory below. Reply in 1 or 2 short plain-English sentences using ₹ currency (max 180 characters total, no markdown/bullets). State clearly whether the rate is a Good Deal, Fair Rate, or Price Jump, and mention pack-size value if relevant (e.g., 500g vs 1L).
Price Memory: ${JSON.stringify(compactBook)}
Selected item: ${targetSummary ? JSON.stringify(targetSummary) : "none"}
Query: "${effectiveQuery}"`;

    const ai = await generateWithAi(prompt);
    return NextResponse.json({
      verdict: ai?.text || localVerdict.verdict,
      tone: localVerdict.tone,
      matchedKey: targetSummary?.key || localVerdict.matchedKey,
      source: ai?.source || "local-smart",
    });
  } catch (error) {
    console.error("price-memory-insight error:", error);
    return NextResponse.json(
      { error: "Could not analyze prices right now." },
      { status: 500 }
    );
  }
}
