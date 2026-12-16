import { createClient } from "@/lib/supabase/client";
import type { SpendReply } from "@/types/database";

/** Saving for family replies. Every function throws when it did not work. */

/** Null when replies are not set up yet (migration 018) */
export async function loadReplies(
  householdId: string
): Promise<SpendReply[] | null> {
  const { data, error } = await createClient()
    .from("spend_replies")
    .select("*")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (!error) return data as SpendReply[];
  if (error.code === "PGRST205" || error.code === "42P01") return null;
  throw error;
}

export async function saveReply(reply: Omit<SpendReply, "id" | "created_at">) {
  const { error } = await createClient()
    .from("spend_replies")
    .upsert(reply, { onConflict: "expense_id,user_id,kind" });
  if (error) throw error;
}

export async function removeReply(
  reply: Pick<SpendReply, "expense_id" | "user_id" | "kind">
) {
  const { error } = await createClient()
    .from("spend_replies")
    .delete()
    .eq("expense_id", reply.expense_id)
    .eq("user_id", reply.user_id)
    .eq("kind", reply.kind);
  if (error) throw error;
}
