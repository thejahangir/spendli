import { createClient } from "@/lib/supabase/client";
import type { Household, SpendAsk, SpendAskAnswer } from "@/types/database";

/**
 * Asking the family before a big spend. It never stops anyone from saving a
 * spend. Every function that saves throws when it did not work.
 */

/** Older questions are forgotten, also when nobody closed them */
const KEEP_DAYS = 30;
export const FIRST_LIMIT = 5000;

export interface Ask extends SpendAsk {
  answers: SpendAskAnswer[];
}

/** Null when it is off, or migration 022 has not been run yet */
export function askLimit(household: Household): number | null {
  const limit = Number(household.ask_above ?? 0);
  return limit > 0 ? limit : null;
}

/** Null when this is not set up yet (migration 022) */
export async function loadAsks(householdId: string): Promise<Ask[] | null> {
  const since = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  const supabase = createClient();
  const [asks, answers] = await Promise.all([
    supabase
      .from("spend_asks")
      .select("*")
      .eq("household_id", householdId)
      .eq("status", "open")
      .gte("created_at", since)
      .order("created_at", { ascending: false }),
    supabase
      .from("spend_ask_answers")
      .select("*")
      .eq("household_id", householdId)
      .gte("created_at", since),
  ]);
  const error = asks.error ?? answers.error;
  if (error?.code === "PGRST205" || error?.code === "42P01") return null;
  if (error) throw error;
  return (asks.data as SpendAsk[]).map((ask) => ({
    ...ask,
    answers: (answers.data as SpendAskAnswer[]).filter(
      (a) => a.ask_id === ask.id
    ),
  }));
}

export async function saveAsk(
  ask: Pick<SpendAsk, "id" | "household_id" | "what" | "amount" | "note">
) {
  const { error } = await createClient().from("spend_asks").insert(ask);
  // Saved the first time already, when the internet failed only on the way back
  if (error && error.code !== "23505") throw error;
}

export async function saveAnswer(
  answer: Pick<SpendAskAnswer, "ask_id" | "user_id" | "household_id" | "answer">
) {
  const { error } = await createClient()
    .from("spend_ask_answers")
    .upsert(answer, { onConflict: "ask_id,user_id" });
  if (error) throw error;
}

export async function closeAsk(id: string, status: "bought" | "dropped") {
  const { error } = await createClient()
    .from("spend_asks")
    .update({ status })
    .eq("id", id);
  if (error) throw error;
}
