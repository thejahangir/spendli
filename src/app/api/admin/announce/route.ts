import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import {
  pushIsReady,
  sendToPhones,
  type StoredSubscription,
} from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const PAGE = 500;

/**
 * Shows a message in the app and sends it to every phone with alerts on.
 * `sent` is null when phone alerts are not set up on the server.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  const days = Math.min(Math.max(Math.round(Number(body?.days)) || 1, 1), 90);

  // The database checks that this is an admin, and writes it in the record
  const admin = await createClient();
  const { error } = await admin.rpc("admin_announce", {
    p_title: title,
    p_body: text,
    p_days: days,
  });
  if (error) {
    const notAdmin = /NOT_ADMIN|permission denied/.test(error.message);
    return NextResponse.json(
      { error: notAdmin ? "NOT_ADMIN" : "NOT_SAVED" },
      { status: notAdmin ? 403 : 400 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !pushIsReady()) return NextResponse.json({ sent: null });

  const supabase = createServiceClient(url, key, {
    auth: { persistSession: false },
  });
  // The same for all phones, so one phone never shows it twice
  const tag = `spendli-news-${Date.now()}`;
  const done = new Set<string>();
  let sent = 0;
  let last = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    // By id and not by page number: phones that are gone are deleted on the way
    const { data, error: readError } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, subscription")
      .gt("id", last)
      .order("id")
      .limit(PAGE);
    if (readError) {
      console.error("announce:", readError.message);
      // It is in the app already. Trying again would show it there twice.
      return NextResponse.json(
        sent ? { sent, phones: done.size } : { sent: null }
      );
    }
    const rows = data as Array<StoredSubscription & { id: string }>;
    const phones = rows.filter((row) => !done.has(row.endpoint));
    for (const phone of phones) done.add(phone.endpoint);
    sent += await sendToPhones(
      supabase,
      phones,
      { title, body: text, tag, about: { type: "news" } },
      // Wakes a sleeping phone. One that is off gets it later, but not once
      // the message has ended.
      { urgency: "high", TTL: days * 86_400 }
    );
    if (rows.length < PAGE) break;
    last = rows[rows.length - 1].id;
  }
  return NextResponse.json({ sent, phones: done.size });
}
