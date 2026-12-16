"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { pushFamilyAlert, replyAlert } from "@/lib/native-notify";
import { loadReplies, removeReply, saveReply } from "@/lib/reply-actions";
import { createClient } from "@/lib/supabase/client";
import type { Expense, Profile, SpendReply } from "@/types/database";

interface Replies {
  /** Newest first */
  all: SpendReply[];
  of: (spendId: string) => SpendReply[];
  me: Profile;
  nameOf: (userId: string) => string;
  /** Puts a reply on a spend, or takes it back. Throws when it did not work. */
  toggle: (spend: Expense, kind: "heart" | "thanks" | "ask") => Promise<void>;
  answer: (spend: Expense, text: string) => Promise<void>;
}

const NONE: SpendReply[] = [];
const RepliesContext = createContext<Replies | null>(null);

/** Null when replies cannot be used: not set up yet, or not loaded */
export const useReplies = () => useContext(RepliesContext);

export function RepliesProvider({
  profile,
  householdId,
  members,
  children,
}: {
  profile: Profile;
  householdId: string;
  members: Profile[];
  children: ReactNode;
}) {
  const [all, setAll] = useState<SpendReply[] | null>(null);
  // Tapping a heart on and off alerts the other person only once
  const alertedRef = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      setAll(await loadReplies(householdId));
    } catch {
      // With weak internet, what is on screen stays
    }
  }, [householdId]);

  useEffect(() => {
    void load();
    // Phones stop live updates while the app is in the background
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [load]);

  const isReady = all !== null;
  useEffect(() => {
    if (!isReady) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`spendli-replies-${householdId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "spend_replies",
          filter: `household_id=eq.${householdId}`,
        },
        () => void load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [householdId, isReady, load]);

  const value = useMemo<Replies | null>(() => {
    if (!all) return null;
    const bySpend = new Map<string, SpendReply[]>();
    for (const r of all) {
      bySpend.set(r.expense_id, [...(bySpend.get(r.expense_id) ?? []), r]);
    }
    const isSame = (a: SpendReply, b: SpendReply) =>
      a.expense_id === b.expense_id &&
      a.user_id === b.user_id &&
      a.kind === b.kind;
    const make = (
      spend: Expense,
      kind: SpendReply["kind"],
      body: string | null
    ): SpendReply => ({
      id: `${spend.id}-${kind}`,
      expense_id: spend.id,
      household_id: householdId,
      user_id: profile.id,
      kind,
      body,
      created_at: new Date().toISOString(),
    });
    const put = async (reply: SpendReply) => {
      const { expense_id, household_id, user_id, kind, body } = reply;
      await saveReply({ expense_id, household_id, user_id, kind, body });
    };
    const alert = (
      spend: Expense,
      kind: SpendReply["kind"],
      onlyUserId: string,
      text?: string
    ) =>
      pushFamilyAlert({
        householdId,
        onlyUserId,
        ...replyAlert(profile.full_name, kind, spend, text),
      });

    return {
      all,
      me: profile,
      of: (id) => bySpend.get(id) ?? NONE,
      nameOf: (id) =>
        members.find((m) => m.id === id)?.full_name ?? "Someone who left",
      async toggle(spend, kind) {
        const reply = make(spend, kind, null);
        const before = all.find((r) => isSame(r, reply));
        // Shows right away, and goes back when it could not be saved
        setAll((now) =>
          before
            ? (now ?? []).filter((r) => !isSame(r, reply))
            : [reply, ...(now ?? [])]
        );
        try {
          await (before ? removeReply(reply) : put(reply));
        } catch (problem) {
          setAll((now) => {
            const others = (now ?? []).filter((r) => !isSame(r, reply));
            return before ? [before, ...others] : others;
          });
          throw problem;
        }
        const key = `${spend.id}-${kind}`;
        if (before || alertedRef.current.has(key)) return;
        alertedRef.current.add(key);
        alert(spend, kind, spend.user_id);
      },
      async answer(spend, text) {
        const reply = make(spend, "answer", text);
        await put(reply);
        setAll((now) => [
          reply,
          ...(now ?? []).filter((r) => !isSame(r, reply)),
        ]);
        for (const r of bySpend.get(spend.id) ?? []) {
          if (r.kind === "ask") alert(spend, "answer", r.user_id, text);
        }
      },
    };
  }, [all, householdId, members, profile]);

  return (
    <RepliesContext.Provider value={value}>{children}</RepliesContext.Provider>
  );
}
