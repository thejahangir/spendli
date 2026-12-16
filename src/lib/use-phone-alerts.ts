import { useCallback, useEffect, useState } from "react";
import {
  enablePhoneNotifications,
  forgetThisPhone,
  notificationPermission,
  subscribeThisPhone,
} from "@/lib/native-notify";

const CHANGED = "spendli-phone-alerts";
const offKey = (userId: string) => `spendli_phone_alerts_off_${userId}`;

/** "ask" = not allowed yet, "blocked" = only the phone settings can change it */
export type PhoneAlerts =
  "unknown" | "unsupported" | "blocked" | "ask" | "off" | "on";

function read(userId: string): PhoneAlerts {
  const permission = notificationPermission();
  if (permission === "unsupported") return "unsupported";
  if (permission === "denied") return "blocked";
  if (permission === "default") return "ask";
  return window.localStorage.getItem(offKey(userId)) ? "off" : "on";
}

/** Alerts on this phone, for the bell list and for My Profile */
export function usePhoneAlerts(userId: string, householdId: string) {
  const [state, setState] = useState<PhoneAlerts>("unknown");

  useEffect(() => {
    const update = () => setState(read(userId));
    update();
    window.addEventListener(CHANGED, update);
    // Allowed or blocked in the phone settings in the meantime
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener(CHANGED, update);
      window.removeEventListener("focus", update);
    };
  }, [userId]);

  const turnOn = useCallback(async () => {
    window.localStorage.removeItem(offKey(userId));
    const problem = await enablePhoneNotifications(householdId);
    window.dispatchEvent(new Event(CHANGED));
    return problem;
  }, [householdId, userId]);

  const turnOff = useCallback(async () => {
    window.localStorage.setItem(offKey(userId), "1");
    window.dispatchEvent(new Event(CHANGED));
    await forgetThisPhone();
  }, [userId]);

  const keepOn = useCallback(() => {
    if (read(userId) === "on") void subscribeThisPhone(householdId);
  }, [householdId, userId]);

  return { state, turnOn, turnOff, keepOn };
}
