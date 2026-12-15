"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "spendli_not_this_bill";
const KEEP = 100;

/** Remembers on this phone which spends were not the payment of a bill. */
export function useNotThisBill() {
  const [answered, setAnswered] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) setAnswered(saved.map(String));
    } catch {
      // Nothing was saved, or it cannot be read
    }
  }, []);

  const sayNotThisBill = useCallback((id: string) => {
    setAnswered((now) => {
      const next = [...now, id].slice(-KEEP);
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // The question only comes back the next time
      }
      return next;
    });
  }, []);

  return { answered, sayNotThisBill };
}
