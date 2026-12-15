import { NextRequest, NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import type { PushSubscription } from "web-push";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

interface StoredSubscription {
  user_id: string;
  endpoint: string;
  subscription: PushSubscription;
}

export async function POST(request: NextRequest) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return NextResponse.json({ ok: true, skipped: "push-not-configured" });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    householdId?: string;
    title?: string;
    body?: string;
    tag?: string;
    kind?: string;
    onlyUserId?: string | null;
  } | null;

  const householdId = body?.householdId;
  const title = body?.title?.trim();
  const message = body?.body?.trim() || "";
  if (!householdId || !title) {
    return NextResponse.json({ error: "Missing alert." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("household_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.household_id !== householdId) {
    return NextResponse.json({ error: "Wrong household." }, { status: 403 });
  }

  const { data: rows } = await supabase
    .from("push_subscriptions")
    .select("user_id, endpoint, subscription")
    .eq("household_id", householdId);

  // Who does not want this kind. Nobody, until migration 016 has been run.
  const { data: muted } = await supabase
    .from("profiles")
    .select("id")
    .eq("household_id", householdId)
    .contains("alerts_off", [body?.kind ?? ""]);
  const mutedIds = new Set((muted ?? []).map((m) => m.id as string));

  const targets = ((rows || []) as StoredSubscription[]).filter((row) => {
    if (row.user_id === user.id || mutedIds.has(row.user_id)) return false;
    if (body?.onlyUserId && row.user_id !== body.onlyUserId) return false;
    return true;
  });

  if (targets.length === 0) {
    return NextResponse.json({ ok: true, sent: 0 });
  }

  setVapidDetails("mailto:hello@spendli.app", publicKey, privateKey);
  const payload = JSON.stringify({
    title,
    body: message,
    tag: body?.tag || `spendli-${title}`,
    url: "/",
  });

  await Promise.all(
    targets.map(async (row) => {
      try {
        await sendNotification(row.subscription, payload);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", row.endpoint);
        }
      }
    })
  );

  return NextResponse.json({ ok: true, sent: targets.length });
}
