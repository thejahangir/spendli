import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isRecordId } from "@/lib/utils";

/** Screen time from the app. Only the server knows the country. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!isRecordId(body?.visit)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  const supabase = await createClient();
  // The database checks who it is and limits every number
  const { error } = await supabase.rpc("track_usage", {
    p_visit: body.visit,
    p_pages: body.pages ?? {},
    p_country: request.headers.get("x-vercel-ip-country"),
    p_device: text(body.device),
    p_system: text(body.system),
    p_browser: text(body.browser),
    p_installed: body.installed === true,
  });
  // Quiet before migration 019: nobody should notice that counting is off
  return NextResponse.json({ ok: !error });
}
