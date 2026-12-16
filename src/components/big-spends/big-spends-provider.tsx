"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AskDialog } from "@/components/big-spends/ask-dialog";
import { AskNote } from "@/components/big-spends/ask-note";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  askLimit,
  closeAsk,
  loadAsks,
  saveAnswer,
  saveAsk,
  type Ask,
} from "@/lib/big-spends";
import { askAlert, askAnswerAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import type { Household, Profile, SpendAskAnswer } from "@/types/database";

/** What the box to ask starts with */
export interface AskStart {
  what?: string;
  amount?: number;
}

interface BigSpends {
  limit: number;
  /** Open ones, newest first */
  asks: Ask[];
  me: Profile;
  nameOf: (userId: string) => string;
  /** Opens the box to ask */
  start: (start?: AskStart) => void;
  send: (ask: {
    id: string;
    what: string;
    amount: number;
    note: string | null;
  }) => Promise<void>;
  answer: (ask: Ask, answer: SpendAskAnswer["answer"]) => Promise<void>;
  close: (id: string, status: "bought" | "dropped") => Promise<void>;
  /** Opens Add Spend with this filled in */
  buy: (ask: Ask) => void;
}

const BigSpendsContext = createContext<BigSpends | null>(null);

/** Null when it is off, not set up yet, or there is nobody to ask */
export const useBigSpends = () => useContext(BigSpendsContext);

interface BigSpendsProviderProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  /** Opened from an alert */
  openId: string | null;
  onCloseOpen: () => void;
  onBuy: (ask: Ask) => void;
  children: ReactNode;
}

export function BigSpendsProvider({
  profile,
  household,
  members,
  openId,
  onCloseOpen,
  onBuy,
  children,
}: BigSpendsProviderProps) {
  const [all, setAll] = useState<Ask[] | null>(null);
  const [starting, setStarting] = useState<AskStart | null>(null);
  const householdId = household.id;
  const limit = askLimit(household);
  const isOn = limit !== null && members.length > 1;

  const load = useCallback(async () => {
    try {
      setAll(await loadAsks(householdId));
    } catch {
      // With weak internet, what is on screen stays
    }
  }, [householdId]);

  useEffect(() => {
    if (!isOn) return;
    void load();
    // Phones stop live updates while the app is in the background
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [isOn, load]);

  const isReady = isOn && all !== null;
  useEffect(() => {
    if (!isReady) return;
    const supabase = createClient();
    const channel = supabase.channel(`spendli-asks-${householdId}`);
    for (const table of ["spend_asks", "spend_ask_answers"]) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `household_id=eq.${householdId}`,
        },
        () => void load()
      );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [householdId, isReady, load]);

  const value = useMemo<BigSpends | null>(() => {
    if (!isReady || limit === null) return null;
    const ids = new Set(members.map((m) => m.id));
    return {
      limit,
      me: profile,
      // Nobody can close the question of somebody who left
      asks: all.filter((a) => ids.has(a.asked_by)),
      nameOf: (id) =>
        members.find((m) => m.id === id)?.full_name ?? "Someone who left",
      start: (start = {}) => setStarting(start),
      async send(ask) {
        await saveAsk({ ...ask, household_id: householdId });
        pushFamilyAlert({ householdId, ...askAlert(profile.full_name, ask) });
        await load();
      },
      async answer(ask, answer) {
        await saveAnswer({
          ask_id: ask.id,
          user_id: profile.id,
          household_id: householdId,
          answer,
        });
        pushFamilyAlert({
          householdId,
          onlyUserId: ask.asked_by,
          ...askAnswerAlert(profile.full_name, answer, ask),
        });
        await load();
      },
      async close(id, status) {
        await closeAsk(id, status);
        setAll((now) => (now ?? []).filter((a) => a.id !== id));
      },
      buy: onBuy,
    };
  }, [all, householdId, isReady, limit, load, members, onBuy, profile]);

  return (
    <BigSpendsContext.Provider value={value}>
      {children}
      {value && starting && (
        <AskDialog start={starting} onClose={() => setStarting(null)} />
      )}
      {value && openId && (
        <OpenedAsk key={openId} id={openId} load={load} onClose={onCloseOpen} />
      )}
    </BigSpendsContext.Provider>
  );
}

/** Opened from an alert, which can be newer than what is on screen */
function OpenedAsk({
  id,
  load,
  onClose,
}: {
  id: string;
  load: () => Promise<void>;
  onClose: () => void;
}) {
  const ask = useBigSpends()?.asks.find((a) => a.id === id);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    void load().then(() => setChecked(true));
  }, [load]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Before a big spend</DialogTitle>
        </DialogHeader>
        <div className="mt-4">
          {ask ? (
            <AskNote ask={ask} onDone={onClose} />
          ) : (
            <p role="status" className="text-sm text-[#000000]">
              {checked
                ? "This is settled. There is nothing left to answer."
                : "Opening..."}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
