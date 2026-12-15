import type { BudgetJar, GoalJar, Household } from "@/types/database";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";

/** Saving for budgets and savings. Every function throws when it did not work. */

/** Shown as it is. Any other error gets the general "check your internet" text. */
export class FriendlyError extends Error {}

export const TRY_AGAIN =
  "Could not save. Check your internet and try again.";

export const errorText = (error: unknown, fallback = TRY_AGAIN) =>
  error instanceof FriendlyError ? error.message : fallback;

const CHANGED_ELSEWHERE =
  "This was just changed on another phone. Please check the amount and try again.";

/** The same id on every retry, so a budget is never made twice. */
export async function saveBudget(budget: {
  id: string;
  household_id: string;
  name: string;
  monthly_limit: number;
  icon: string;
}) {
  const { error } = await createClient()
    .from("budget_jars")
    .upsert(budget, { onConflict: "id" });
  if (error) throw error;
}

/** Changes a limit only when nobody else changed it in the meantime. */
async function changeLimit(jar: BudgetJar, from: number, to: number) {
  const { data, error } = await createClient()
    .from("budget_jars")
    .update({ monthly_limit: to })
    .eq("id", jar.id)
    .eq("monthly_limit", from)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new FriendlyError(CHANGED_ELSEWHERE);
}

export async function moveLimit(from: BudgetJar, to: BudgetJar, amount: number) {
  const fromLimit = Number(from.monthly_limit || 0);
  const toLimit = Number(to.monthly_limit || 0);
  await changeLimit(from, fromLimit, fromLimit - amount);
  try {
    await changeLimit(to, toLimit, toLimit + amount);
  } catch (error) {
    try {
      await changeLimit(from, fromLimit - amount, fromLimit);
    } catch {
      throw new FriendlyError(
        `Only half of this worked. Please check the limit of ${from.name}.`
      );
    }
    throw error;
  }
}

/** Only the person who added a spend can change it. */
export async function putInBudget(expenseId: string, jarId: string) {
  const { data, error } = await createClient()
    .from("expenses")
    .update({ jar_id: jarId })
    .eq("id", expenseId)
    .select("id");
  if (error) throw error;
  if (!data?.length) {
    throw new FriendlyError("Only the person who added this spend can change it.");
  }
}

/** Runs after the Undo time is over. Spends stay saved in every case. */
export async function deleteBudget(
  jar: BudgetJar,
  moveToId: string,
  profileId: string
) {
  const supabase = createClient();
  let movedIds: string[] = [];
  if (moveToId) {
    const { data, error } = await supabase
      .from("expenses")
      .update({ jar_id: moveToId })
      .eq("jar_id", jar.id)
      .eq("user_id", profileId)
      .select("id");
    if (error) throw error;
    movedIds = (data ?? []).map((e) => e.id as string);
  }
  const { error } = await supabase.from("budget_jars").delete().eq("id", jar.id);
  if (error) {
    if (movedIds.length) {
      await supabase
        .from("expenses")
        .update({ jar_id: jar.id })
        .in("id", movedIds);
    }
    throw error;
  }
}

export type MoneyPlace = "cash" | "bank" | "none";

const toDeltas = (place: MoneyPlace, amount: number) => ({
  cashDelta: place === "cash" ? amount : 0,
  bankDelta: place === "bank" ? amount : 0,
});

/**
 * Adds money to savings (amount above zero) or takes it out (below zero).
 * Without a goal it is the Emergency Savings.
 */
export async function moveSavings(
  household: Household,
  goal: GoalJar | null,
  amount: number,
  place: MoneyPlace
) {
  const saved = Number(
    (goal ? goal.saved_amount : household.rainy_day_savings) || 0
  );
  if (saved + amount < 0) {
    throw new FriendlyError("There is not that much saved here.");
  }
  if (!goal) {
    const ok = await adjustHouseholdBalances(household, {
      savingsDelta: amount,
      ...toDeltas(place, -amount),
    });
    if (!ok) throw new Error("Balances not updated");
    return;
  }

  const setSaved = async (from: number, to: number) => {
    const { data, error } = await createClient()
      .from("goal_jars")
      .update({ saved_amount: to })
      .eq("id", goal.id)
      .eq("saved_amount", from)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new FriendlyError(CHANGED_ELSEWHERE);
  };
  await setSaved(saved, saved + amount);
  const ok = await adjustHouseholdBalances(
    household,
    toDeltas(place, -amount)
  ).catch(() => false);
  if (!ok) {
    try {
      await setSaved(saved + amount, saved);
    } catch {
      throw new FriendlyError(
        `${goal.title} was updated, but your cash and bank balance was not. Please check it.`
      );
    }
    throw new Error("Balances not updated");
  }
}

export async function saveGoal(goal: {
  id: string;
  household_id: string;
  title: string;
  icon: string;
  target_amount: number;
  target_date: string;
  is_family_treat_jar: boolean;
}) {
  // saved_amount is left out, so editing a goal never touches its money
  const { error } = await createClient()
    .from("goal_jars")
    .upsert(goal, { onConflict: "id" });
  if (error) throw error;
}

/** Runs after the Undo time is over. Returns a note when something needs checking. */
export async function deleteGoal(
  goal: GoalJar,
  household: Household,
  place: MoneyPlace
): Promise<string | null> {
  const { data, error } = await createClient()
    .from("goal_jars")
    .delete()
    .eq("id", goal.id)
    .select("saved_amount");
  if (error) throw error;
  // Already deleted on another phone: the money must not be returned twice
  const saved = Number(data?.[0]?.saved_amount || 0);
  if (saved <= 0 || place === "none") return null;
  const ok = await adjustHouseholdBalances(
    household,
    toDeltas(place, saved)
  ).catch(() => false);
  return ok ? null : "Goal deleted. Please check your cash and bank balance.";
}
