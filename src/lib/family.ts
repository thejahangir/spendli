import type { Expense, Profile } from "@/types/database";

/** Names, links and wording for the Family page. */

/** Shows everyone by what the family calls them. */
export function withFamilyName<T extends Pick<Profile, "full_name" | "nickname">>(
  person: T
): T {
  return person.nickname ? { ...person, full_name: person.nickname } : person;
}

/** False until migration 014 has been run. */
export const hasFamilyHeads = (members: Profile[]) =>
  members.some((m) => m.is_head !== undefined);

/** Who becomes head when the last one leaves. The database uses the same order. */
export function nextHead(members: Profile[], leavingId: string) {
  const others = members.filter((m) => m.id !== leavingId);
  if (others.some((m) => m.is_head)) return null;
  const key = (m: Profile) => `${m.joined_at ?? ""}|${m.created_at}`;
  return [...others].sort((a, b) => key(a).localeCompare(key(b)))[0] ?? null;
}

// ---------------------------------------------------------------- Inviting

const JOIN_KEY = "spendli_join_code";

export const cleanCode = (text: string) =>
  text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

export const joinLink = (code: string) =>
  `${window.location.origin}/?join=${code}`;

export const inviteText = (homeName: string, code: string) =>
  `Join our family "${homeName}" on Spendli!\n\nOpen this link: ${joinLink(
    code
  )}\n\nOr use this family code: *${code}*`;

/**
 * Keeps the code from an invite link until the person has signed in, and
 * takes it out of the address bar. Returns the code when there was one.
 */
export function keepJoinCode(): string | null {
  const url = new URL(window.location.href);
  const code = cleanCode(url.searchParams.get("join") ?? "");
  if (!url.searchParams.has("join")) return null;
  url.searchParams.delete("join");
  window.history.replaceState(null, "", url);
  if (code.length !== 6) return null;
  window.localStorage.setItem(JOIN_KEY, code);
  return code;
}

export const readJoinCode = () => window.localStorage.getItem(JOIN_KEY);
export const forgetJoinCode = () => window.localStorage.removeItem(JOIN_KEY);

// --------------------------------------------------------------- Reminders

/** Days since this person last added a shared spend. Null when none is known. */
export function daysSinceAdded(
  memberId: string,
  expenses: Expense[],
  now = new Date()
): number | null {
  const times = expenses
    .filter((e) => e.user_id === memberId && !e.is_private)
    .map((e) => new Date(e.created_at).getTime())
    .filter(Number.isFinite);
  if (!times.length) return null;
  const midnight = (d: Date) => new Date(d).setHours(0, 0, 0, 0);
  const last = new Date(Math.max(...times));
  return Math.max(0, Math.round((midnight(now) - midnight(last)) / 86_400_000));
}

export function describeAdded(days: number | null): string {
  if (days === null) return "No spends added lately";
  if (days === 0) return "Added a spend today";
  if (days === 1) return "Added a spend yesterday";
  return `Last added a spend ${days} days ago`;
}

export const needsReminder = (days: number | null) =>
  days === null || days >= 3;

export const reminderText = (name: string) =>
  `Hi ${
    name.split(" ")[0]
  }! If you bought anything for the house, please add it in Spendli. It takes a few seconds.`;
