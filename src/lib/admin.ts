import { createClient as createSideClient } from "@supabase/supabase-js";
import { authErrorText } from "@/lib/auth-errors";
import { FriendlyError } from "@/lib/budget-actions";
import { createClient } from "@/lib/supabase/client";

/** Everything the admin pages can ask for. See migration 019 for the limits. */

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  family: string | null;
  joined: string;
  last_active: string | null;
  blocked: boolean;
  /** In the last 30 days */
  seconds: number;
  visits: number;
  device: string | null;
  system: string | null;
  browser: string | null;
  country: string | null;
  installed: boolean;
  alerts: boolean;
  has_spend: boolean;
}

export interface AdminFamily {
  id: string;
  name: string;
  created: string;
  members: number;
  last_active: string | null;
  seconds: number;
  has_spend: boolean;
}

export interface Listed<T> {
  total: number;
  rows: T[];
}

export interface Overview {
  users: number;
  families: number;
  shared_families: number;
  new_users: number;
  new_before: number;
  active_today: number;
  active_week: number;
  active_month: number;
  installed: number;
  alerts: number;
  blocked: number;
  counting_since: string | null;
  days: Array<{ day: string; new: number; active: number }>;
}

export interface NamedVisits {
  name: string;
  visits: number;
}

export interface Usage {
  seconds: number;
  people: number;
  visits: number;
  installed: number;
  days: Array<{ day: string; seconds: number; visits: number }>;
  hours: Array<{ hour: number; visits: number }>;
  pages: Array<{
    page: string;
    people: number;
    opens: number;
    seconds: number;
  }>;
  countries: NamedVisits[];
  devices: NamedVisits[];
  systems: NamedVisits[];
  browsers: NamedVisits[];
}

export type Visitors =
  | { state: "not-set-up" | "failed" }
  | {
      state: "ready";
      days: Array<{ day: string; visitors: number; views: number }>;
      countries: NamedVisits[];
      devices: NamedVisits[];
      systems: NamedVisits[];
      browsers: NamedVisits[];
      sources: NamedVisits[];
    };

export interface Growth {
  signed_up: number;
  in_family: number;
  has_spend: number;
  old_7: number;
  back_7: number;
  old_30: number;
  back_30: number;
}

export interface Health {
  counts: Partial<Record<string, number>>;
  days: Array<{ day: string; errors: number }>;
  errors: Array<{
    message: string;
    page: string | null;
    times: number;
    people: number;
    last_at: string;
  }>;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  starts_at: string;
  ends_at: string;
}

export interface AdminLogRow {
  id: number;
  admin_email: string;
  at: string;
  action: string;
  detail: string | null;
}

async function ask<T>(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await createClient().rpc(name, args);
  if (!error) return data as T;
  if (error.code === "PGRST202") {
    throw new FriendlyError(
      "This needs the newest SQL file. Run it in Supabase first."
    );
  }
  throw new FriendlyError(
    error.message.includes("NOT_ADMIN")
      ? "Your login has ended. Please log in again."
      : error.message.includes("USER_NOT_FOUND")
        ? "This user is not there any more."
        : "Could not do this. Check your internet and try again."
  );
}

const PAGE_SIZE = 50;

export const openAdmin = () => ask<void>("admin_open");
export const getOverview = (days: number) =>
  ask<Overview>("admin_overview", { p_days: days });
export const getUsers = (
  search: string,
  filter: string,
  sort: string,
  page: number
) =>
  ask<Listed<AdminUser>>("admin_users", {
    p_search: search,
    p_filter: filter,
    p_sort: sort,
    p_limit: PAGE_SIZE,
    p_offset: page * PAGE_SIZE,
  });
export const downloadUsers = () => ask<AdminUser[]>("admin_download_users");
export const getFamilies = (search: string, filter: string, page: number) =>
  ask<Listed<AdminFamily>>("admin_families", {
    p_search: search,
    p_filter: filter,
    p_limit: PAGE_SIZE,
    p_offset: page * PAGE_SIZE,
  });
export const getUsage = (days: number) =>
  ask<Usage>("admin_usage", { p_days: days });
export const getGrowth = (days: number) =>
  ask<Growth>("admin_growth", { p_days: days });
export const getHealth = (days: number) =>
  ask<Health>("admin_health", { p_days: days });
export const getAnnouncements = () =>
  ask<Announcement[]>("admin_announcements");

export interface SentAlert {
  sent?: number;
  phones?: number;
  /** Why it was only shown in the app */
  problem?: "no-keys" | "no-sql" | "not-read";
}

async function sendAnnouncement(message: object): Promise<SentAlert> {
  const response = await fetch("/api/admin/announce", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  if (response.ok) return await response.json();
  throw new FriendlyError(
    response.status === 403
      ? "Your login has ended. Please log in again."
      : response.status === 504
        ? "The phones took too long to answer. The message is shown in the app, but some phones may not have got it."
        : "Could not do this. Check your internet and try again."
  );
}

export const announce = (title: string, body: string, days: number) =>
  sendAnnouncement({ title, body, days });
/** Only the phone alert, for a message that is in the app already */
export const sendToPhonesAgain = (id: string) =>
  sendAnnouncement({ again: id });

export const stopAnnouncement = (id: string) =>
  ask<void>("admin_stop_announcement", { p_id: id });
/** Gone from the app and from the list. Needs migration 021. */
export const deleteAnnouncement = (id: string) =>
  ask<void>("admin_delete_announcement", { p_id: id });
export const blockUser = (id: string, block: boolean) =>
  ask<void>("admin_block", { p_user_id: id, p_block: block });
export const getRecord = (page: number) =>
  ask<Listed<AdminLogRow>>("admin_record", {
    p_limit: PAGE_SIZE,
    p_offset: page * PAGE_SIZE,
  });

export async function getVisitors(days: number): Promise<Visitors> {
  const response = await fetch(`/api/admin/visitors?days=${days}`);
  return response.ok ? await response.json() : { state: "failed" };
}

/** The "Forgot password" email, sent for somebody else */
export async function sendPasswordEmail(userId: string) {
  const email = await ask<string>("admin_password_email", {
    p_user_id: userId,
  });
  // The normal login remembers a secret in this browser, and then the link
  // would only work here. This one works on the phone of the user.
  const side = createSideClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "spendli-admin-email",
      },
    }
  );
  const { error } = await side.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/?reset=1`,
  });
  if (error) throw new FriendlyError(authErrorText(error));
}

// ---------------------------------------------------------------- Wording

export const PAGE_NAMES: Record<string, string> = {
  home: "Home",
  add: "Add Spend",
  jars: "Monthly Budgets",
  vendors: "Monthly Payments",
  udhaar: "Udhaar",
  shopping: "Shopping List",
  market: "Bring Home",
  reports: "Month Wise Summary",
  family: "Family",
  forecast: "Upcoming Bills",
  about: "About Spendli",
  profile: "My Profile",
  ask: "Ask Spendli",
  start: "Setting up a family",
};

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string | null): string {
  if (!code) return "Not known";
  try {
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** 4500 seconds becomes "1 h 15 min" */
export function timeText(seconds: number): string {
  if (seconds > 0 && seconds < 60) return "Under 1 min";
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
export const dateOf = (at: string) => DATE.format(new Date(at));
export const momentOf = (at: string) => TIME.format(new Date(at));

export function agoText(at: string | null): string {
  if (!at) return "Never";
  const minutes = Math.floor((Date.now() - Date.parse(at)) / 60_000);
  if (minutes < 5) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days > 30) return dateOf(at);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

/** A file that opens in Excel */
export function usersFile(users: AdminUser[]): string {
  const yes = (value: boolean) => (value ? "Yes" : "No");
  const cell = (value: string) =>
    // A name that starts like a formula must not run in Excel
    `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  const head = [
    "Name",
    "Email",
    "Family",
    "Joined",
    "Last active",
    "Minutes (30 days)",
    "Visits (30 days)",
    "Used on",
    "System",
    "Browser",
    "Country",
    "App installed",
    "Alerts on",
    "Added a spend",
    "Blocked",
  ];
  const rows = users.map((u) => [
    u.name,
    u.email,
    u.family ?? "",
    dateOf(u.joined),
    u.last_active ? dateOf(u.last_active) : "",
    String(Math.round(u.seconds / 60)),
    String(u.visits),
    u.device ?? "",
    u.system ?? "",
    u.browser ?? "",
    u.country ? countryName(u.country) : "",
    yes(u.installed),
    yes(u.alerts),
    yes(u.has_spend),
    yes(u.blocked),
  ]);
  return `﻿${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}`;
}
