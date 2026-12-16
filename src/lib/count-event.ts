import type { SupabaseClient } from "@supabase/supabase-js";

export type CountedEvent =
  | "bill_photo"
  | "bill_photo_failed"
  | "list_photo"
  | "list_photo_failed"
  | "ask"
  | "ask_failed"
  | "alert"
  | "alert_failed";

/** Counts for the App Health page. Never stops or breaks the real work. */
export async function countEvent(
  supabase: SupabaseClient,
  what: CountedEvent,
  count = 1
) {
  if (count < 1) return;
  try {
    await supabase.rpc("count_event", { p_what: what, p_count: count });
  } catch {
    // Not counted
  }
}
