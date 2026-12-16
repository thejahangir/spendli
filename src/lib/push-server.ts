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

export interface StoredSubscription {
  user_id: string;
  endpoint: string;
  subscription: PushSubscription;
}

export interface AlertMessage {
  title: string;
  body: string;
  tag?: string;
  about?: AlertAbout;
}

/** False when the keys for phone alerts are missing */
export function pushIsReady(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  setVapidDetails("mailto:hello@spendli.app", publicKey, privateKey);
  return true;
}

export async function sendToPhones(
  supabase: SupabaseClient,
  phones: StoredSubscription[],
  { title, body, tag, about }: AlertMessage,
  options?: RequestOptions
): Promise<number> {
  const extras = alertExtras(about);
  const payload = JSON.stringify({
    ...extras,
    title,
    body,
    tag: extras.tag ?? tag ?? `spendli-${title}-${body}`.slice(0, 140),
  });
  const sent = await Promise.all(
    phones.map(async (row) => {
      try {
        await sendNotification(row.subscription, payload, options);
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // This phone does not take alerts any more
        if (status === 404 || status === 410) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", row.endpoint);
        }
        return false;
      }
    })
  );
  const good = sent.filter(Boolean).length;
  await countEvent(supabase, "alert", good);
  await countEvent(supabase, "alert_failed", sent.length - good);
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
