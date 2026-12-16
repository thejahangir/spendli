"use client";

import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { Check } from "lucide-react";
import { ErrorNote } from "@/components/budgets/parts";
import { errorText } from "@/lib/budget-actions";

const SAVE_FAILED =
  "Not saved. Check your internet and try again. What you typed is still here.";

interface AutoSaveOptions {
  /** What is saved now */
  current: string;
  /** What is wrong with it, or null */
  check: (text: string) => string | null;
  work: (text: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

/**
 * Saves one field when the person is done with it: Enter, or going somewhere
 * else. Never while typing, as the whole family would see half an amount.
 */
export function useAutoSave(options: AutoSaveOptions) {
  // Null while nothing is typed, so a change from another phone shows up
  const [typed, setTyped] = useState<string | null>(null);
  const [status, setStatus] = useState<"saving" | "saved" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const busyRef = useRef(false);
  const goneRef = useRef(false);
  const skipRef = useRef(false);
  const latest = useRef({ ...options, typed, error });
  useEffect(() => {
    latest.current = { ...options, typed, error };
  });

  useEffect(() => {
    if (status !== "saved") return;
    const timer = setTimeout(() => setStatus(null), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  // Leaving the page counts as being done too
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
      const last = latest.current;
      const text = last.typed?.trim();
      if (busyRef.current || text === undefined || last.error) return;
      if (text === last.current || last.check(text)) return;
      last
        .work(text)
        .then(last.onRefresh)
        .catch(() => {});
    };
  }, []);

  async function commit(next: string | null = typed) {
    if (next === null || busyRef.current) return;
    const text = next.trim();
    setCanRetry(false);
    if (text === options.current) {
      setTyped(null);
      setError(null);
      return;
    }
    const problem = options.check(text);
    setError(problem);
    if (problem) return;

    busyRef.current = true;
    setTyped(text);
    setStatus("saving");
    let failed: string | null = null;
    try {
      await options.work(text);
    } catch (reason) {
      failed = errorText(reason, SAVE_FAILED);
    }
    try {
      await options.onRefresh();
    } catch {
      // It is saved all the same
    }
    busyRef.current = false;
    if (goneRef.current) return;
    setStatus(failed ? null : "saved");
    setError(failed);
    setCanRetry(Boolean(failed));
    if (!failed) setTyped(null);
  }

  return {
    value: typed ?? options.current,
    status,
    error,
    saving: status === "saving",
    change(text: string) {
      setTyped(text);
      setError(null);
      setCanRetry(false);
    },
    commit,
    reset() {
      setTyped(null);
      setError(null);
    },
    retry: canRetry ? () => void commit() : undefined,
    /** For a button that changes the same thing, so both do not save at once */
    skipBlur: () => {
      skipRef.current = true;
    },
    /** For the element around the field */
    around: {
      onFocus: () => {
        skipRef.current = false;
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        // Only looking at another app, like the bank, to read the amount
        if (document.activeElement === event.target) return;
        if (skipRef.current) {
          skipRef.current = false;
          return;
        }
        void commit();
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        void commit();
      },
    },
  };
}

type AutoSave = ReturnType<typeof useAutoSave>;

/** Next to the label, so nothing on the page moves when it shows */
export function SaveStatus({ status }: Pick<AutoSave, "status">) {
  return (
    <span
      aria-live="polite"
      className="inline-flex shrink-0 items-center gap-1 text-xs text-[#000000]"
    >
      {status === "saving" && "Saving..."}
      {status === "saved" && (
        <>
          <Check className="h-3.5 w-3.5 text-[#008000]" />
          Saved
        </>
      )}
    </span>
  );
}

export function SaveProblem({
  error,
  retry,
}: Pick<AutoSave, "error" | "retry">) {
  return (
    <>
      <ErrorNote text={error} />
      {retry && (
        <button
          type="button"
          onClick={retry}
          className="min-h-[44px] text-sm font-medium text-[#390099]"
        >
          Try again
        </button>
      )}
    </>
  );
}
