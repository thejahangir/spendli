import { formatExactAmount } from "@/lib/add-spend-helpers";
import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";
import { formatShortDate, getTodayIso } from "@/lib/utils";
import type {
  UdhaarEntry,
  UdhaarKind,
  UdhaarPerson,
  UdhaarPlace,
} from "@/types/database";

/** Money given, money taken and things taken from a shop to pay later. */

export const balanceOf = (person: UdhaarPerson) => Number(person.balance || 0);

export const isUdhaarLate = (person: UdhaarPerson) =>
  balanceOf(person) !== 0 &&
  Boolean(person.due_on) &&
  person.due_on! < getTodayIso();

export function dueLine(person: UdhaarPerson): string {
  if (balanceOf(person) === 0) return "All settled";
  if (!person.due_on) return person.kind === "shop" ? "Shop khata" : "No date";
  const day = formatShortDate(person.due_on);
  return isUdhaarLate(person) ? `Was due on ${day}` : `By ${day}`;
}

/** For the red note on Home */
export function lateText(person: UdhaarPerson): string {
  const balance = balanceOf(person);
  const amount = formatExactAmount(Math.abs(balance));
  const day = formatShortDate(person.due_on ?? "");
  return balance > 0
    ? `${person.name} was to give you ${amount} by ${day}`
    : `You were to give ${person.name} ${amount} by ${day}`;
}

export function sortUdhaar(people: UdhaarPerson[]): UdhaarPerson[] {
  const day = (p: UdhaarPerson) => p.due_on ?? "9999";
  return [...people].sort(
    (a, b) =>
      day(a).localeCompare(day(b)) ||
      Math.abs(balanceOf(b)) - Math.abs(balanceOf(a))
  );
}

/** What an entry is called, for a person or a shop */
export function entryLabel(kind: UdhaarKind, person: UdhaarPerson["kind"]) {
  if (kind === "credit") return "Took things";
  if (kind === "gave") return person === "shop" ? "You paid" : "You gave";
  return person === "shop" ? "They gave back" : "You got";
}

export function reminderText(person: UdhaarPerson): string {
  return `Namaste ${person.name}, a small reminder: ${formatExactAmount(
    balanceOf(person)
  )} is still left to give back. Please send it when you can. Thank you!`;
}

const FRIENDLY: Record<string, string> = {
  PERSON_NOT_FOUND: "This was just deleted on another phone.",
  BAD_AMOUNT: "Please enter an amount.",
};

function toFriendly(error: { message: string; code?: string }): Error {
  // The function from migration 023 is missing
  if (["PGRST202", "42883"].includes(error.code ?? "")) {
    return new FriendlyError(
      "This page is being updated. Saving will work a little later."
    );
  }
  const code = Object.keys(FRIENDLY).find((c) => error.message.includes(c));
  return code ? new FriendlyError(FRIENDLY[code]) : new Error(error.message);
}

export interface UdhaarDraft {
  /** The same on every try, so it is never saved twice */
  id: string;
  personId: string;
  /** Only for somebody new */
  name: string | null;
  phone: string | null;
  personKind: UdhaarPerson["kind"];
  kind: UdhaarKind;
  amount: number;
  place: UdhaarPlace;
  day: string;
  note: string;
  dueOn: string | null;
  asSpend: boolean;
  category: string;
  jarId: string;
}

export async function saveUdhaar(draft: UdhaarDraft) {
  const { error } = await createClient().rpc("save_udhaar", {
    p_id: draft.id,
    p_person_id: draft.personId,
    p_name: draft.name,
    p_phone: draft.phone,
    p_person_kind: draft.personKind,
    p_kind: draft.kind,
    p_amount: draft.amount,
    p_place: draft.place,
    p_day: draft.day,
    p_note: draft.note || null,
    p_due_on: draft.dueOn,
    p_as_spend: draft.asSpend,
    p_category: draft.category,
    p_jar_id: draft.jarId || null,
  });
  if (error) throw toFriendly(error);
}

export async function deleteUdhaarEntry(id: string) {
  const { error } = await createClient().rpc("delete_udhaar", { p_id: id });
  if (error) throw toFriendly(error);
}

export async function changeUdhaarPerson(
  id: string,
  change: { name: string; phone: string | null; due_on: string | null }
) {
  const { data, error } = await createClient()
    .from("udhaar_people")
    .update(change)
    .eq("id", id)
    .select("id");
  if (error) throw toFriendly(error);
  if (!data.length) throw new FriendlyError(FRIENDLY.PERSON_NOT_FOUND);
}

/** Runs after the Undo time is over. Balances and spends stay as they are. */
export async function deleteUdhaarPerson(id: string) {
  const { error } = await createClient()
    .from("udhaar_people")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export const ENTRIES_SHOWN = 100;

/** The newest first */
export async function loadUdhaarEntries(
  personId: string
): Promise<UdhaarEntry[]> {
  const { data, error } = await createClient()
    .from("udhaar_entries")
    .select("*")
    .eq("person_id", personId)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(ENTRIES_SHOWN);
  if (error) throw error;
  return data as UdhaarEntry[];
}
