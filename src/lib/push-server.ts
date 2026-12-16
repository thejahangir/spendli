import type { SupabaseClient } from "@supabase/supabase-js";
import {
  sendNotification,
  setVapidDetails,
  type PushSubscription,
  type RequestOptions,
} from "web-push";
import { alertExtras, type AlertAbout, type AlertKind } from "@/lib/alerts";
import { countEvent } from "@/lib/count-event";

/** Sending phone alerts. Only for the server. */

/** Where to send alerts for one phone */
export interface PhoneAddress {
  endpoint: string;
  subscription: PushSubscription;
}

export interface StoredSubscription extends PhoneAddress {
  user_id: string;
}

export interface AlertMessage {
  title: string;
  body: string;
  tag?: string;
  about?: AlertAbout;
}

/** False when the keys for phone alerts are missing or wrong */
export function pushIsReady(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  try {
    setVapidDetails("mailto:hello@spendli.app", publicKey, privateKey);
    return true;
  } catch (error) {
    console.error("phone alert keys:", error);
    return false;
  }
}

/** "gone" = alerts were switched off there, "refused" = the keys do not fit */
export type PhoneResult = "sent" | "gone" | "refused" | "failed";

function toPayload({ title, body, tag, about }: AlertMessage): string {
  const extras = alertExtras(about);
  return JSON.stringify({
    ...extras,
    title,
    body,
    tag: extras.tag ?? tag ?? `spendli-${title}-${body}`.slice(0, 140),
  });
}

export async function sendToPhone(
  supabase: SupabaseClient,
  phone: PhoneAddress,
  message: AlertMessage,
  options?: RequestOptions
): Promise<PhoneResult> {
  try {
    await sendNotification(phone.subscription, toPayload(message), options);
    return "sent";
  } catch (err) {
    const { statusCode, body } = err as { statusCode?: number; body?: string };
    // This phone does not take alerts any more
    if (statusCode === 404 || statusCode === 410) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", phone.endpoint);
      return "gone";
    }
    console.error("phone alert:", statusCode ?? err, body ?? "");
    return statusCode === 400 || statusCode === 401 || statusCode === 403
      ? "refused"
      : "failed";
  }
}

export async function sendToPhones(
  supabase: SupabaseClient,
  phones: StoredSubscription[],
  message: AlertMessage,
  options?: RequestOptions
): Promise<number> {
  const results = await Promise.all(
    phones.map((phone) => sendToPhone(supabase, phone, message, options))
  );
  const good = results.filter((r) => r === "sent").length;
  await countEvent(supabase, "alert", good);
  await countEvent(supabase, "alert_failed", results.length - good);
  return good;
}

/** To the phones of the family, but never to the person who did it. */
export async function sendToFamily(
  supabase: SupabaseClient,
  to: {
    householdId: string;
    senderId: string;
    kind?: AlertKind | string;
    onlyUserId?: string | null;
  },
  message: AlertMessage
): Promise<number> {
  if (!pushIsReady()) return 0;
  const { data: rows } = await supabase
    .from("push_subscriptions")
    .select("user_id, endpoint, subscription")
    .eq("household_id", to.householdId);

  // Who does not want this kind. Nobody, until migration 016 has been run.
  const { data: muted } = await supabase
    .from("profiles")
    .select("id")
    .eq("household_id", to.householdId)
    .contains("alerts_off", [to.kind ?? ""]);
  const mutedIds = new Set((muted ?? []).map((m) => m.id as string));

  const phones = ((rows ?? []) as StoredSubscription[]).filter(
    (row) =>
      row.user_id !== to.senderId &&
      !mutedIds.has(row.user_id) &&
      (!to.onlyUserId || row.user_id === to.onlyUserId)
  );
  return phones.length ? sendToPhones(supabase, phones, message) : 0;
}
