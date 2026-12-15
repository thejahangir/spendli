"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { addMonths, currentMonth, monthsBetween, rangeOf } from "@/lib/past-months";
import type { BudgetHistoryRow, Expense } from "@/types/database";

const PAGE = 1000;

/** The server sends at most 1000 rows at a time, so this asks until all are here. */
async function loadSpends(
  householdId: string,
  from: string,
  to: string
): Promise<Expense[]> {
  const all: Expense[] = [];
  for (;;) {
    const { data, error } = await createClient()
      .from("expenses")
      .select("*")
      .eq("household_id", householdId)
      .gte("expense_date", rangeOf(from).startIso)
      .lte("expense_date", rangeOf(to).endIso)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(all.length, all.length + PAGE - 1);
    if (error) throw error;
    all.push(...((data as Expense[]) ?? []));
    if (!data || data.length < PAGE) return all;
  }
}

/**
 * Spends of every month in a range. Each month is stored under its own name,
 * so a slow answer can never show up under another month.
 * A new version means something was saved: everything is loaded again, while
 * what is on screen stays.
 */
export function usePastSpends(
  householdId: string,
  from: string,
  to: string,
  version: unknown
) {
  const [byMonth, setByMonth] = useState<Record<string, Expense[]>>({});
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fresh = useRef(new Set<string>());
  const versionRef = useRef(version);

  useEffect(() => {
    if (versionRef.current !== version) {
      versionRef.current = version;
      fresh.current = new Set();
    }
    const missing = monthsBetween(from, to).filter(
      (m) => !fresh.current.has(m)
    );
    if (!missing.length) return;
    let current = true;
    setFailed(false);
    const first = missing[0];
    const last = missing[missing.length - 1];
    loadSpends(householdId, first, last)
      .then((spends) => {
        // Something was saved meanwhile, and a newer load is on its way
        if (versionRef.current !== version) return;
        const loaded: Record<string, Expense[]> = {};
        for (const m of monthsBetween(first, last)) {
          loaded[m] = [];
          fresh.current.add(m);
        }
        for (const e of spends) loaded[e.expense_date.slice(0, 7)]?.push(e);
        setByMonth((now) => ({ ...now, ...loaded }));
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [householdId, from, to, version, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!failed) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed, retry]);

  return { byMonth, failed, retry };
}

export interface PastInfo {
  /** The oldest month with a spend */
  first: string;
  history: BudgetHistoryRow[];
}

/** How far back the family can look, and the budgets of old months. */
export function usePastInfo(householdId: string, version: unknown) {
  const [info, setInfo] = useState<PastInfo | null>(null);

  useEffect(() => {
    let current = true;
    const supabase = createClient();
    const now = currentMonth();
    Promise.all([
      supabase
        .from("expenses")
        .select("expense_date")
        .eq("household_id", householdId)
        .order("expense_date", { ascending: true })
        .limit(1),
      // Missing until migration 013 has been run: then today's budget is used
      supabase
        .from("budget_history")
        .select("budget_id, month, amount")
        .eq("household_id", householdId),
    ])
      .then(([oldest, history]) => {
        if (!current) return;
        const day = oldest.data?.[0]?.expense_date as string | undefined;
        const month = day?.slice(0, 7) ?? now;
        setInfo((before) => ({
          first: oldest.error
            ? before?.first ?? addMonths(now, -11)
            : month > now
            ? now
            : month,
          history: history.error
            ? before?.history ?? []
            : (history.data as BudgetHistoryRow[]),
        }));
      })
      .catch(() => {
        if (current) {
          setInfo(
            (before) => before ?? { first: addMonths(now, -11), history: [] }
          );
        }
      });
    return () => {
      current = false;
    };
  }, [householdId, version]);

  return info;
}
