"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UndoToastState } from "@/components/ui/undo-toast";

const UNDO_WINDOW_MS = 5000;

export interface DelayedDelete {
  id: string;
  /** e.g. "Groceries" */
  name: string;
  /** More things to hide, when many are deleted together */
  alsoHide?: string[];
  /** Does the real delete. May return a note that should be shown. */
  run: () => Promise<string | null | void>;
}

/**
 * Hides something right away and deletes it once the Undo time is over.
 * Lives at app level so opening another page never cancels the delete.
 */
export function useDelayedDelete(onRefresh: () => Promise<void>) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const startDelete = useCallback(
    ({ id, name, alsoHide = [], run }: DelayedDelete) => {
      if (timersRef.current.has(id)) return;
      const hide = (value: boolean) =>
        setHidden((now) => ({
          ...now,
          ...Object.fromEntries([id, ...alsoHide].map((key) => [key, value])),
        }));
      hide(true);
      timersRef.current.set(
        id,
        setTimeout(async () => {
          timersRef.current.delete(id);
          try {
            const note = await run();
            if (note) {
              setToast({ id: `note-${id}`, message: note, tone: "error" });
            }
          } catch {
            hide(false);
            setToast({
              id: `err-${id}`,
              message: `Could not delete ${name}. We put it back.`,
              tone: "error",
            });
            return;
          }
          await onRefresh();
        }, UNDO_WINDOW_MS)
      );
      setToast({
        id: `del-${id}-${Date.now()}`,
        message: `Deleted ${name}`,
        onUndo: () => {
          const pending = timersRef.current.get(id);
          if (!pending) return;
          clearTimeout(pending);
          timersRef.current.delete(id);
          hide(false);
        },
      });
    },
    [onRefresh]
  );

  return { hidden, startDelete, toast, dismissToast };
}
