import { NextRequest, NextResponse } from "next/server";
import type { AlertAbout } from "@/lib/alerts";
import { pushIsReady, sendToFamily } from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";
import { isRecordId } from "@/lib/utils";

export const runtime = "nodejs";

const ABOUT = ["spend", "question", "reply", "ask", "ask-answer"] as const;

/** Other phones only get buttons about a spend that can be real */
function checkAbout(about: unknown): AlertAbout | undefined {
  const { type, id } = (about ?? {}) as { type?: unknown; id?: unknown };
  const known = ABOUT.find((a) => a === type);
  return known && isRecordId(id) ? { type: known, id } : undefined;
}

export async function POST(request: NextRequest) {
  if (!pushIsReady()) {
    return NextResponse.json({ ok: true, skipped: "push-not-configured" });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please log in first." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    householdId?: string;
    title?: string;
    body?: string;
    tag?: string;
    kind?: string;
    onlyUserId?: string | null;
    about?: unknown;
  } | null;

  const householdId = body?.householdId;
  const title = body?.title?.trim();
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

  const sent = await sendToFamily(
    supabase,
    {
      householdId,
      senderId: user.id,
      kind: body?.kind,
      onlyUserId: body?.onlyUserId,
    },
    {
      title,
      body: body?.body?.trim() || "",
      tag: body?.tag,
      about: checkAbout(body?.about),
    }
  );
  return NextResponse.json({ ok: true, sent });
}
