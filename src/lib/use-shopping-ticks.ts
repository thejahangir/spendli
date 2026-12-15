"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { pushFamilyAlert } from "@/lib/native-notify";
import { summarizeItems } from "@/lib/market-list";
import type { ShoppingItem } from "@/types/database";

interface Tick {
  on: boolean;
  at: string;
}
type Ticks = Record<string, Tick>;

const RETRY_MS = 15_000;
const storageKey = (householdId: string) => `spendli_shop_ticks_${householdId}`;

/**
 * Ticks show right away and are kept on the phone until they are saved, so a
 * shop with weak internet loses nothing. Lives at app level, so opening
 * another page does not stop the saving.
 */
export function useShoppingTicks(
  householdId: string | null,
  profileId: string | null,
  onSaved: (id: string, change: Partial<ShoppingItem>) => void
) {
  const [ticks, setTicks] = useState<Ticks>({});
  const ticksRef = useRef<Ticks>({});
  const busyRef = useRef(false);

  const keep = useCallback(
    (next: Ticks) => {
      ticksRef.current = next;
      setTicks(next);
      if (!householdId) return;
      try {
        const key = storageKey(householdId);
        if (Object.keys(next).length) {
          window.localStorage.setItem(key, JSON.stringify(next));
        } else {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Still works, as long as Spendli stays open
      }
    },
    [householdId]
  );

  const drop = useCallback(
    (ids: string[]) => {
      const next = { ...ticksRef.current };
      for (const id of ids) delete next[id];
      keep(next);
    },
    [keep]
  );

  const flush = useCallback(async () => {
    if (busyRef.current || !householdId) return;
    busyRef.current = true;
    try {
      for (;;) {
        const entry = Object.entries(ticksRef.current)[0];
        if (!entry) return;
        const [id, tick] = entry;
        const change = {
          is_checked: tick.on,
          checked_at: tick.on ? tick.at : null,
          checked_by: tick.on ? profileId : null,
        };
        const { error } = await createClient()
          .from("shopping_list")
          .update(change)
          .eq("id", id)
          // A trip that someone finished meanwhile stays finished
          .is("settled_at", null);
        if (error) return;
        onSaved(id, change);
        // A newer tap on the same item is saved in the next round
        if (ticksRef.current[id] === tick) drop([id]);
      }
    } catch {
      // No internet: tried again below
    } finally {
      busyRef.current = false;
    }
  }, [drop, householdId, onSaved, profileId]);

  useEffect(() => {
    if (!householdId) return;
    try {
      const saved = window.localStorage.getItem(storageKey(householdId));
      const parsed: unknown = saved ? JSON.parse(saved) : {};
      keep(parsed && typeof parsed === "object" ? (parsed as Ticks) : {});
    } catch {
      keep({});
    }
    flush();
  }, [flush, householdId, keep]);

  const waiting = Object.keys(ticks).length;
  useEffect(() => {
    if (waiting === 0) return;
    const timer = setInterval(flush, RETRY_MS);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", flush);
    };
  }, [flush, waiting]);

  const toggle = useCallback(
    (item: ShoppingItem) => {
      keep({
        ...ticksRef.current,
        [item.id]: { on: !item.is_checked, at: new Date().toISOString() },
      });
      flush();
    },
    [flush, keep]
  );

  const withTicks = (items: ShoppingItem[]) =>
    items.map((item) => {
      const tick = ticks[item.id];
      return tick && !item.settled_at
        ? {
            ...item,
            is_checked: tick.on,
            checked_at: tick.on ? tick.at : null,
            checked_by: tick.on ? profileId : null,
          }
        : item;
    });

  return { withTicks, toggle, forgetTicks: drop, waiting };
}

const ALERT_WAIT_MS = 20_000;

/** One alert for everything a person adds in one go, not one for each item. */
export function useAddedAlert() {
  const queueRef = useRef<{
    householdId: string;
    who: string;
    items: Array<{ item_name: string }>;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    const queue = queueRef.current;
    queueRef.current = null;
    if (!queue?.items.length) return;
    const count = queue.items.length;
    pushFamilyAlert({
      householdId: queue.householdId,
      kind: "shopping",
      title:
        count === 1
          ? `${queue.who} added ${queue.items[0].item_name}`
          : `${queue.who} added ${count} items`,
      body:
        count === 1
          ? "Shopping List"
          : `${summarizeItems(queue.items, 3)} • Shopping List`,
    });
  }, []);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") send();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      send();
    };
  }, [send]);

  return useCallback(
    (
      householdId: string,
      who: string,
      items: Array<{ item_name: string }>,
      urgent: boolean
    ) => {
      if (urgent) {
        pushFamilyAlert({
          householdId,
          kind: "shopping",
          title: `Urgent: ${who} needs ${summarizeItems(items, 3)}`,
          body: "Shopping List",
        });
        return;
      }
      queueRef.current = {
        householdId,
        who,
        items: [...(queueRef.current?.items ?? []), ...items],
      };
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(send, ALERT_WAIT_MS);
    },
    [send]
  );
}
