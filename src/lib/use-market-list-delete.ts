"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MarketRequest } from "@/types/database";
import type { UndoToastState } from "@/components/ui/undo-toast";
import { describeList } from "@/lib/market-list";
import { createClient } from "@/lib/supabase/client";

const UNDO_WINDOW_MS = 5000;

/**
 * Hides a Bring Home list right away, then deletes it once the Undo time is
 * over. Lives at app level so opening another page never cancels the delete.
 */
export function useMarketListDelete(onRefresh: () => Promise<void>) {
  const [hiddenListIds, setHiddenListIds] = useState<Record<string, boolean>>(
    {}
  );
  const [listToast, setListToast] = useState<UndoToastState | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const dismissListToast = useCallback(() => setListToast(null), []);

  const deleteList = useCallback(
    (request: MarketRequest) => {
      if (timersRef.current.has(request.id)) return;
      const setHidden = (hidden: boolean) =>
        setHiddenListIds((prev) => ({ ...prev, [request.id]: hidden }));
      setHidden(true);

      const timer = setTimeout(async () => {
        timersRef.current.delete(request.id);
        try {
          const { error } = await createClient()
            .from("market_requests")
            .delete()
            .eq("id", request.id);
          if (error) throw error;
        } catch {
          setHidden(false);
          setListToast({
            id: `list-err-${request.id}`,
            message: "Could not delete. We put the list back.",
            tone: "error",
          });
          return;
        }
        await onRefresh();
      }, UNDO_WINDOW_MS);
      timersRef.current.set(request.id, timer);

      setListToast({
        id: `list-del-${request.id}-${Date.now()}`,
        message: `Removed list: ${describeList(request).name}`,
        onUndo: () => {
          const pending = timersRef.current.get(request.id);
          if (!pending) return;
          clearTimeout(pending);
          timersRef.current.delete(request.id);
          setHidden(false);
        },
      });
    },
    [onRefresh]
  );

  return { hiddenListIds, deleteList, listToast, dismissListToast };
}
