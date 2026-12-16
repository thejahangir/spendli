import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Bills this person put off with "Remind me tomorrow", and until which day.
 * Null while it is not known yet. Empty until migration 018 has been run.
 */
export function useSnoozedBills(version: string) {
  const [snoozed, setSnoozed] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let gone = false;
    const load = async () => {
      const { data } = await createClient()
        .from("bill_snoozes")
        .select("bill_id, remind_on");
      if (gone) return;
      if (!data) {
        setSnoozed((now) => now ?? {});
        return;
      }
      setSnoozed(Object.fromEntries(data.map((s) => [s.bill_id, s.remind_on])));
    };
    void load();
    // The button on the alert may have been tapped in the meantime
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [version]);
  return snoozed;
}
