"use client";

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
} from "react";
import { amountInWords, cleanAmount, withCommas } from "@/lib/amount-text";

interface MoneyFieldProps extends Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type" | "inputMode"
> {
  /** Without commas, like "18000" */
  value: string;
  onChange: (value: string) => void;
}

/** Shows commas while typing. The rest of the app never sees them. */
export const MoneyField = forwardRef<HTMLInputElement, MoneyFieldProps>(
  function MoneyField({ value, onChange, ...props }, ref) {
    const inputRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => inputRef.current!);
    // How many digits are before the cursor, as commas come and go around it
    const [cursor, setCursor] = useState<{ digits: number } | null>(null);

    useLayoutEffect(() => {
      const input = inputRef.current;
      if (!cursor || !input || document.activeElement !== input) return;
      let at = 0;
      for (let left = cursor.digits; left > 0 && at < input.value.length; at++)
        if (input.value[at] !== ",") left--;
      input.setSelectionRange(at, at);
    }, [cursor]);

    function change(event: ChangeEvent<HTMLInputElement>) {
      const { value: typed, selectionStart } = event.target;
      let next = cleanAmount(typed);
      let digits = cleanAmount(
        typed.slice(0, selectionStart ?? typed.length)
      ).length;
      // Only a comma was deleted, so take the digit next to it instead
      if (next === value && typed.length < withCommas(value).length) {
        const how = (event.nativeEvent as InputEvent).inputType;
        if (how === "deleteContentBackward" && digits > 0) digits--;
        if (how?.startsWith("deleteContent")) {
          next = next.slice(0, digits) + next.slice(digits + 1);
        }
      }
      setCursor({ digits });
      onChange(next);
    }

    return (
      <input
        {...props}
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={withCommas(value)}
        onChange={change}
      />
    );
  }
);

/** The amount in words, so a wrong zero is easy to see */
export function AmountWords({ id, value }: { id?: string; value: string }) {
  const text = amountInWords(value);
  if (!text) return null;
  return (
    <p id={id} className="text-xs text-[#000000]/75">
      {text}
    </p>
  );
}
