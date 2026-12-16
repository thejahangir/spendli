"use client";

import { Eye, EyeOff } from "lucide-react";
import { useHideAmounts } from "@/lib/hide-amounts";

export function HideAmountsButton() {
  const { isHidden, toggle } = useHideAmounts();
  const label = isHidden ? "Show amounts" : "Hide amounts";
  const Icon = isHidden ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
        isHidden
          ? "bg-[#9e0059]/10 text-[#9e0059]"
          : "text-[#000000] hover:bg-[#000000]/5"
      }`}
    >
      <Icon aria-hidden className="h-5 w-5" />
    </button>
  );
}
