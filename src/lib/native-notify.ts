import { createClient } from "@/lib/supabase/client";
import {
  alertExtras,
  askAlert,
  askAnswerAlert,
  expensePhoneAlert,
  replyAlert,
  ALERT_KINDS,
  type AlertAbout,
  type AlertKind,
} from "@/lib/alerts";

export {
  ALERT_KINDS,
  askAlert,
  askAnswerAlert,
  expensePhoneAlert,
  replyAlert,
  type AlertKind,
};

export function nativeNotificationTag(title: string, body: string) {
  return `spendli-${title}-${body}`.slice(0, 140);
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function notificationsSupported() {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator
  );
}

export function notificationPermission():
  NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

export async function showNativeNotification(input: {
  title: string;
  body: string;
  tag?: string;
  about?: AlertAbout;
}) {
  if (!notificationsSupported() || Notification.permission !== "granted")
    return;

  const title = input.title;
  const { url, tag, actions, about } = alertExtras(input.about);
  const options: NotificationOptions = {
    body: input.body,
    icon: "/icons/pwa-192.png",
    badge: "/icons/favicon-spendli.png",
    tag: tag || input.tag || nativeNotificationTag(input.title, input.body),
    data: { url, about },
  };

  try {
    const registration = await navigator.serviceWorker.ready;
    // The buttons are missing in the types, not in the browser
    await registration.showNotification(title, {
      ...options,
      actions,
    } as NotificationOptions);
  } catch {
    try {
      new Notification(title, options);
    } catch {
      // The phone blocked system notifications.
    }
  }
}

/** Why this phone gets no alerts. Null when all is well. */
export type PhoneProblem =
  "not-allowed" | "no-keys" | "no-service" | "not-saved" | null;

export async function enablePhoneNotifications(
  householdId: string
): Promise<PhoneProblem> {
  if (!notificationsSupported()) return "not-allowed";
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
  return subscribeThisPhone(householdId);
}

/** "ready" waits forever when the app has no service worker */
async function serviceWorker() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("No service worker")), 10_000)
    ),
  ]);
}

/** True when the phone was registered with the key that is used today */
function hasKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const used = subscription.options?.applicationServerKey;
  // Some browsers do not tell
  if (!used) return true;
  const bytes = new Uint8Array(used);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

export async function subscribeThisPhone(
  householdId: string
): Promise<PhoneProblem> {
  if (!notificationsSupported() || Notification.permission !== "granted") {
    return "not-allowed";
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) return "no-keys";
  if (!householdId) return "not-saved";

  let subscription: PushSubscription | null;
  try {
    const key = urlBase64ToUint8Array(publicKey);
    const { pushManager } = await serviceWorker();
    subscription = await pushManager.getSubscription();
    // Nothing would arrive with an old key, so the phone is registered again
    if (subscription && !hasKey(subscription, key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
  } catch {
    // For example on an iPhone, before Spendli is on the Home Screen
    return "no-service";
  }
  try {
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ householdId, subscription }),
    });
    return response.ok ? null : "not-saved";
  } catch {
    return "not-saved";
  }
}

/** Registers this phone once more and sends an alert to it */
export async function testThisPhone(
  householdId: string
): Promise<PhoneProblem | "gone" | "refused" | "failed"> {
  const problem = await subscribeThisPhone(householdId);
  if (problem) return problem;
  try {
    const subscription = await currentSubscription();
    const response = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription?.endpoint }),
    });
    const { result } = await response.json();
    return result === "sent" ? null : result;
  } catch {
    return "failed";
  }
}

async function currentSubscription() {
  if (!notificationsSupported()) return null;
  // Not "ready", which waits forever when the app has no service worker
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

/** No more family alerts on this phone, also not the ones still showing */
export async function forgetThisPhone() {
  try {
    const subscription = await currentSubscription();
    if (subscription) {
      await createClient()
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", subscription.endpoint);
      await subscription.unsubscribe();
    }
    const registration = await navigator.serviceWorker?.getRegistration();
    const showing = (await registration?.getNotifications()) ?? [];
    showing.forEach((n) => n.close());
  } catch {
    // Without alerts there is nothing to stop
  }
}

/** Stops the alerts of one person on all their other phones */
export async function forgetOtherPhones() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const others = supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", data.session.user.id);
  const subscription = await currentSubscription();
  await (subscription ? others.neq("endpoint", subscription.endpoint) : others);
}

export function pushFamilyAlert(input: {
  householdId: string;
  kind: AlertKind;
  title: string;
  body: string;
  onlyUserId?: string | null;
  about?: AlertAbout;
}) {
  if (!input.householdId || !input.title) return;
  const tag = nativeNotificationTag(input.title, input.body);
  fetch("/api/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, tag }),
    // Still sent when Spendli is closed right after
    keepalive: true,
  }).catch(() => {});
}
