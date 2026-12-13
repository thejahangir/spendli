import { formatCurrency } from "@/lib/utils";

export function nativeNotificationTag(title: string, body: string) {
  return `spendli-${title}-${body}`.slice(0, 140);
}

export function expensePhoneAlert(
  actorName: string,
  amount: number,
  category: string,
  note?: string | null
) {
  return {
    title: `${actorName} logged ${formatCurrency(amount)}`,
    body: `${category}${note ? ` — ${note}` : ""}`,
  };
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

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

export async function showNativeNotification(input: {
  title: string;
  body: string;
  tag?: string;
}) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;

  const title = input.title;
  const options: NotificationOptions = {
    body: input.body,
    icon: "/icons/pwa-192.png",
    badge: "/icons/favicon-spendli.png",
    tag: input.tag || nativeNotificationTag(input.title, input.body),
    data: { url: "/" },
  };

  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(title, options);
  } catch {
    try {
      new Notification(title, options);
    } catch {
      // The phone blocked system notifications.
    }
  }
}

export async function enablePhoneNotifications(householdId: string) {
  if (!notificationsSupported()) return "unsupported" as const;
  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission === "granted") {
    await subscribeThisPhone(householdId);
  }
  return permission;
}

export async function subscribeThisPhone(householdId: string) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey || !householdId) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        householdId,
        subscription,
      }),
    });
  } catch {
    // Push setup can fail before the phone is installed to the home screen.
  }
}

export function pushFamilyAlert(input: {
  householdId: string;
  title: string;
  body: string;
  onlyUserId?: string | null;
}) {
  if (!input.householdId || !input.title) return;
  const tag = nativeNotificationTag(input.title, input.body);
  fetch("/api/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, tag }),
  }).catch(() => {});
}
