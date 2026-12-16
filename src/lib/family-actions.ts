import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";
import type { Household, JoinRequest } from "@/types/database";

/** Saving for the Family page. Every function throws when it did not work. */

const FRIENDLY: Record<string, string> = {
  BAD_CODE:
    "No family has this code. Please check it, or ask your family for the new one.",
  IN_FAMILY: "You are already in a family. Leave it first to join another one.",
  NOT_HEAD: "Only a family head can do this.",
  NOT_FAMILY: "This person is not in your family any more.",
  MADE_HOME: "This person started the family, so they stay family head.",
  LAST_HEAD:
    "A family needs at least one head. Make someone else family head first.",
  IS_HEAD:
    "A family head cannot be removed. Take away their family head role first.",
};

const isMissing = (error: { code?: string }) =>
  ["PGRST202", "PGRST205", "42883", "42P01"].includes(error.code ?? "");

function toFriendly(error: { message: string; code?: string }): Error {
  // A function from migration 014 is missing
  if (isMissing(error)) {
    return new FriendlyError(
      "This page is being updated. This will work a little later."
    );
  }
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  return code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

async function run<T = void>(name: string, args?: object): Promise<T> {
  const { data, error } = await createClient().rpc(name, args);
  if (error) throw toFriendly(error);
  return data as T;
}

/** Changes one thing only, so nobody else's change is undone. */
export async function saveHome(
  household: Household,
  key: "name" | "monthly_budget_limit" | "ask_above",
  value: string | number | null
) {
  const before = household[key] ?? null;
  const change = createClient()
    .from("households")
    .update({ [key]: value })
    .eq("id", household.id);
  const { data, error } = await (
    before === null ? change.is(key, null) : change.eq(key, before)
  ).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) {
    throw new FriendlyError(
      "Someone in your family changed this a moment ago. Save again to use yours."
    );
  }
}

/** "joined" only happens until migration 014 has been run. */
export async function askToJoin(code: string): Promise<"asked" | "joined"> {
  const supabase = createClient();
  const { error } = await supabase.rpc("ask_to_join", { p_code: code });
  if (!error) return "asked";
  if (!isMissing(error)) throw toFriendly(error);

  const { error: oldError } = await supabase.rpc("join_household_by_code", {
    code,
  });
  if (!oldError) return "joined";
  throw /no family home/i.test(oldError.message)
    ? new FriendlyError(FRIENDLY.BAD_CODE)
    : new Error(oldError.message);
}

/** My own request. Null when there is none. */
export async function getMyRequest(
  userId: string
): Promise<JoinRequest | null> {
  const { data, error } = await createClient()
    .from("join_requests")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (isMissing(error)) return null;
    throw new Error(error.message);
  }
  return data as JoinRequest | null;
}

export async function takeBackRequest(userId: string) {
  const { error } = await createClient()
    .from("join_requests")
    .delete()
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function answerRequest(userId: string, allow: boolean) {
  const found = await run<boolean>("answer_join", {
    p_user_id: userId,
    p_allow: allow,
  });
  if (!found) {
    throw new FriendlyError(
      "This request is not there any more. Someone may have answered it already."
    );
  }
}

export const getNewCode = () => run<string>("new_family_code");

export const setFamilyHead = (userId: string, head: boolean) =>
  run("set_family_head", { p_user_id: userId, p_head: head });

export const removeMember = (userId: string) =>
  run("remove_household_member", { target_user_id: userId });

export const leaveFamily = () => run("leave_family");

export const setNickname = (userId: string, name: string) =>
  run("set_nickname", { p_user_id: userId, p_name: name });
