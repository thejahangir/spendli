"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PhoneInputProps
  extends Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** A phone number with +91 in front. Typing "+" first allows another country. */
export function PhoneInput({
  value,
  onChange,
  className,
  ...props
}: PhoneInputProps) {
  const abroad = value.trimStart().startsWith("+");
  return (
    <div className="relative">
      {!abroad && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base text-[#000000]"
        >
          +91
        </span>
      )}
      <Input
        {...props}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="98765 43210"
        maxLength={20}
        value={value}
        // Filled in by the phone itself, it may start with +91
        onChange={(e) =>
          onChange(e.target.value.replace(/^\s*\+91[\s-]*(?=\d)/, ""))
        }
        className={cn(!abroad && "pl-14", className)}
      />
    </div>
  );
}
