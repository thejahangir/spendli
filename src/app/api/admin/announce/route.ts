import { NextRequest, NextResponse } from "next/server";
import { countEvent } from "@/lib/count-event";
import { pushIsReady, sendToPhone, type PhoneAddress } from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** As many as admin_phones gives at once, see migration 020 */
const PAGE = 500;

/**
 * Shows a message in the app and sends it to every phone with alerts on.
 * `problem` tells why it could only be shown in the app.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const admin = await createClient();

  let title = typeof body?.title === "string" ? body.title.trim() : "";
  let text = typeof body?.body === "string" ? body.body.trim() : "";
  let days = Math.min(Math.max(Math.round(Number(body?.days)) || 1, 1), 90);

  if (body?.again) {
    // Only to the phones once more. The text is the one people see in the app.
    const { data: isAdmin } = await admin.rpc("is_admin");
    if (isAdmin !== true) {
      return NextResponse.json({ error: "NOT_ADMIN" }, { status: 403 });
    }
    const { data: shown } = await admin
      .from("announcements")
      .select("title, body, ends_at")
      .eq("id", String(body.again))
      .maybeSingle();
    if (!shown) {
      return NextResponse.json({ error: "ENDED" }, { status: 400 });
    }
    title = shown.title;
    text = shown.body;
    days = (Date.parse(shown.ends_at) - Date.now()) / 86_400_000;
  } else {
    // The database checks that this is an admin, and writes it in the record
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
  }

  if (!pushIsReady()) return NextResponse.json({ problem: "no-keys" });

  const message = {
    title,
    body: text,
    // The same for all phones, so one phone never shows it twice
    tag: `spendli-news-${Date.now()}`,
    about: { type: "news" as const },
  };
  // Wakes a sleeping phone. One that is off gets it later, but not once the
  // message has ended. Alert services keep nothing longer than 28 days.
  const options = {
    urgency: "high" as const,
    TTL: Math.max(Math.round(Math.min(days, 28) * 86_400), 60),
  };
  const done = new Set<string>();
  let sent = 0;
  let last: string | undefined;
  for (;;) {
    const { data, error: readError } = await admin.rpc(
      "admin_phones",
      last ? { p_after: last } : {}
    );
    if (readError) {
      console.error("announce:", readError.message);
      // It is in the app already. Trying again would show it there twice.
      return NextResponse.json({
        problem: readError.code === "PGRST202" ? "no-sql" : "not-read",
      });
    }
    const rows = data as Array<PhoneAddress & { id: string }>;
    const phones = rows.filter((row) => !done.has(row.endpoint));
    for (const phone of phones) done.add(phone.endpoint);
    const results = await Promise.all(
      phones.map((phone) => sendToPhone(admin, phone, message, options))
    );
    const good = results.filter((result) => result === "sent").length;
    sent += good;
    await countEvent(admin, "alert", good);
    await countEvent(admin, "alert_failed", results.length - good);
    const gone = phones.filter((_, i) => results[i] === "gone");
    if (gone.length) {
      await admin.rpc("admin_forget_phones", {
        p_endpoints: gone.map((phone) => phone.endpoint),
      });
    }
    if (rows.length < PAGE) break;
    last = rows[rows.length - 1].id;
  }
  return NextResponse.json({ sent, phones: done.size });
}
