"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Expense, Household } from "@/types/database";
import type { UndoToastState } from "@/components/ui/undo-toast";
import { adjustHouseholdBalances } from "@/lib/household-actions";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";

const UNDO_WINDOW_MS = 5000;

/**
 * Hides a spend right away, then deletes it for real once the Undo time is over.
 * Lives at app level (not inside a tab) so switching tabs never cancels a delete.
 */
export function useExpenseDelete(
  household: Household | null,
  onRefresh: () => Promise<void>
) {
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const householdRef = useRef(household);

  useEffect(() => {
    householdRef.current = household;
  }, [household]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const unhide = useCallback((id: string) => {
    setHiddenIds((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  }, []);

  const dismissUndoToast = useCallback(() => setUndoToast(null), []);

  const deleteExpense = useCallback(
    (expense: Expense) => {
      if (timersRef.current.has(expense.id)) return;
      setHiddenIds((prev) => ({ ...prev, [expense.id]: true }));

      const restoreWithError = (message: string) => {
        unhide(expense.id);
        setUndoToast({ id: `err-${expense.id}`, message, tone: "error" });
      };

      const timer = setTimeout(async () => {
        timersRef.current.delete(expense.id);
        let wasDeleted = false;
        try {
          const { data, error } = await createClient()
            .from("expenses")
            .delete()
            .eq("id", expense.id)
            .select("id");
          if (error) {
            restoreWithError("Could not delete. We put the spend back.");
            return;
          }
          // Nothing deleted means it was already removed on another phone,
          // and the money was given back there
          wasDeleted = data.length > 0;
        } catch {
          restoreWithError("Network issue. We put the spend back.");
          return;
        }

        // The spend is gone now: a problem below must not bring it back on screen
        try {
          const amt = Number(expense.amount || 0);
          const currentHousehold = householdRef.current;
          if (wasDeleted && amt > 0 && currentHousehold) {
            const isCash = expense.payment_method === "cash";
            const updated = await adjustHouseholdBalances(currentHousehold, {
              cashDelta: isCash ? amt : 0,
              bankDelta: isCash ? 0 : amt,
            });
            if (!updated) throw new Error("Balance not updated");
          }
          await onRefresh();
        } catch {
          setUndoToast({
            id: `err-balance-${expense.id}`,
            message: "Deleted. Please check your balance.",
            tone: "error",
          });
        }
      }, UNDO_WINDOW_MS);

      timersRef.current.set(expense.id, timer);

      setUndoToast({
        id: `del-${expense.id}-${Date.now()}`,
        message: `Removed ${expense.note || expense.category} (${formatCurrency(
          Number(expense.amount || 0)
        )})`,
        onUndo: () => {
          const pending = timersRef.current.get(expense.id);
          if (!pending) return;
          clearTimeout(pending);
          timersRef.current.delete(expense.id);
          unhide(expense.id);
        },
      });
    },
    [onRefresh, unhide]
  );

  return { hiddenIds, deleteExpense, undoToast, dismissUndoToast };
}
