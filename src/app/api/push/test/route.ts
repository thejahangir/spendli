import { NextRequest, NextResponse } from "next/server";
import {
  pushIsReady,
  sendToPhone,
  type StoredSubscription,
} from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** A test alert to the phone that asks for it, with the reason when it fails */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ result: "not-saved" }, { status: 401 });
  }
  if (!pushIsReady()) return NextResponse.json({ result: "no-keys" });

  const body = (await request.json().catch(() => null)) as {
    endpoint?: unknown;
  } | null;
  // Only what is saved for this person, never an address from outside
  const { data } = await supabase
    .from("push_subscriptions")
    .select("user_id, endpoint, subscription")
    .eq("user_id", user.id)
    .eq("endpoint", String(body?.endpoint ?? ""))
    .maybeSingle();
  if (!data) return NextResponse.json({ result: "not-saved" });

  const result = await sendToPhone(supabase, data as StoredSubscription, {
    title: "Alerts are working",
    body: "This is a test from Spendli. You can close the app and still get alerts.",
    tag: `spendli-test-${Date.now()}`,
  });
  return NextResponse.json({ result });
}
