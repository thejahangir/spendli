"use client";

import { useRef, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { errorText } from "@/lib/budget-actions";

/** Runs one save at a time and keeps the error text. */
export function useSaving(fallback?: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // State updates are too slow to stop a double tap
  const busyRef = useRef(false);

  async function save(work: () => Promise<void>): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (problem) {
      setError(errorText(problem, fallback));
      return false;
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  return { saving, error, setError, save };
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
    >
      {text}
    </p>
  );
}

export function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-[44px] rounded-full border px-4 text-xs font-medium transition-colors ${
        active
          ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
          : "border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
      }`}
    >
      {children}
    </button>
  );
}

/** Only digits and one dot reach the field, whatever is typed or pasted. */
export const cleanAmount = (text: string) =>
  text.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

export function AmountInput({
  id,
  value,
  onChange,
  step,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Shows minus and plus buttons that change the amount by this much */
  step?: number;
}) {
  const change = (by: number) =>
    onChange(String(Math.max(0, (Number(value) || 0) + by)));
  const buttonClass =
    "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#390099] hover:bg-[#F8F9FA]";
  return (
    <div className="flex gap-2">
      {step && (
        <button
          type="button"
          aria-label={`${step} less`}
          onClick={() => change(-step)}
          className={buttonClass}
        >
          <Minus className="h-4 w-4" />
        </button>
      )}
      <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-[#000000]/65">
          ₹
        </span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(cleanAmount(e.target.value))}
          className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] pl-8 pr-3 text-base font-medium tabular-nums text-[#000000] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
        />
      </div>
      {step && (
        <button
          type="button"
          aria-label={`${step} more`}
          onClick={() => change(step)}
          className={buttonClass}
        >
          <Plus className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
