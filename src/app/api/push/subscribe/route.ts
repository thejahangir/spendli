import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    householdId?: string;
    subscription?: { endpoint?: string };
  } | null;

  const householdId = body?.householdId;
  const subscription = body?.subscription;
  const endpoint = subscription?.endpoint;
  if (!householdId || !subscription || !endpoint) {
    return NextResponse.json({ error: "Missing subscription." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("household_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.household_id !== householdId) {
    return NextResponse.json({ error: "Wrong household." }, { status: 403 });
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      household_id: householdId,
      endpoint,
      subscription,
    },
    { onConflict: "user_id,endpoint" }
  );

  // Someone else may have used this phone before. Missing until migration 016.
  await supabase.rpc("claim_phone", { p_endpoint: endpoint });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
