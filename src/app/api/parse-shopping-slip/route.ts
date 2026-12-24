import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { countEvent } from "@/lib/count-event";
import { createClient } from "@/lib/supabase/server";
import { MARKET_SUB_CATEGORIES, toMarketCategory } from "@/lib/market-list";

const CATEGORY_NAMES = MARKET_SUB_CATEGORIES.map((c) => `"${c.name}"`).join(", ");

export interface ParsedSlipItem {
  item_name: string;
  quantity_label: string;
  category: string;
}

function parseArrayFromText(raw: string): Array<Record<string, unknown>> {
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");
  if (start === -1 || end === -1) {
    throw new Error("Could not find shopping items in the photo.");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Array<
    Record<string, unknown>
  >;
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

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Please attach a photo of your handwritten shopping slip." },
          { status: 400 }
        );
      }
      const buffer = await file.arrayBuffer();
      base64Data = Buffer.from(buffer).toString("base64");
      mimeType = file.type || "image/jpeg";
    } else {
      const body = (await request.json()) as {
        imageBase64?: string;
        mimeType?: string;
      };
      if (!body.imageBase64) {
        return NextResponse.json(
          { error: "Please provide a shopping slip photo." },
          { status: 400 }
        );
      }
      base64Data = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      mimeType = body.mimeType || "image/jpeg";
    }

    const prompt = `You are Spendli's friendly family shopping slip reader. Read this photo of a handwritten paper shopping list or note (it may contain English or Indian household items like Atta, Milk, Dahi, Tamatar, Pyaaz, Bhindi, Crocin, etc.).
Extract each item as a JSON array of objects, each with:
- "item_name": clear plain English item name (e.g. "Milk", "Tomatoes", "Cooking Oil", "Crocin Tablets")
- "quantity_label": quantity written on the slip (e.g. "1 L", "500 g", "2 kg", "1 Pack"). If no quantity is written, use "1 Pack".
- "category": one of [${CATEGORY_NAMES}].

Return ONLY a valid JSON array.`;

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

      const parsed = parseArrayFromText(response.text || "[]");
      const items: ParsedSlipItem[] = parsed
        .map((row) => {
          const itemName = String(row.item_name || "").trim();
          if (!itemName) return null;
          return {
            item_name: itemName,
            quantity_label: String(row.quantity_label || "1 Pack").trim(),
            category: toMarketCategory(
              String(row.category || ""),
              itemName
            ),
          };
        })
        .filter((x): x is ParsedSlipItem => x !== null);

      await countEvent(await createClient(), "list_photo");
      return NextResponse.json({ items, source: "gemini" });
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
                  image_url: { url: `data:${mimeType};base64,${base64Data}` },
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
      const parsed = parseArrayFromText(
        payload.choices?.[0]?.message?.content || "[]"
      );
      const items: ParsedSlipItem[] = parsed
        .map((row) => {
          const itemName = String(row.item_name || "").trim();
          if (!itemName) return null;
          return {
            item_name: itemName,
            quantity_label: String(row.quantity_label || "1 Pack").trim(),
            category: toMarketCategory(
              String(row.category || ""),
              itemName
            ),
          };
        })
        .filter((x): x is ParsedSlipItem => x !== null);

      await countEvent(await createClient(), "list_photo");
      return NextResponse.json({ items, source: "openai" });
    }

    // Friendly preview fallback when no AI key is configured
    const demoItems: ParsedSlipItem[] = [
      { item_name: "Milk", quantity_label: "2 L", category: "Milk & Dairy" },
      {
        item_name: "Tomatoes",
        quantity_label: "1 kg",
        category: "Vegetables",
      },
      {
        item_name: "Cooking Oil",
        quantity_label: "1 L",
        category: "Oil, Sugar & Masala",
      },
    ];

    return NextResponse.json({
      items: demoItems,
      source: "demo",
      message:
        "Add GEMINI_API_KEY in .env.local to scan real handwritten slips. Showing sample items so you can test.",
    });
  } catch (error) {
    console.error("parse-shopping-slip error:", error);
    await countEvent(await createClient(), "list_photo_failed");
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not read items from this slip photo.",
      },
      { status: 500 }
    );
  }
}
