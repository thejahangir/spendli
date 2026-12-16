"use client";

import { Eye, EyeOff } from "lucide-react";
import { useHideAmounts } from "@/lib/hide-amounts";
import { cn } from "@/lib/utils";

/** The eye beside the big amount on Home */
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
      className="-my-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
    >
      <Icon aria-hidden className="h-5 w-5" />
    </button>
  );
}

/** On every page while amounts are hidden, so nobody wonders where they went */
export function AmountsHiddenPill({ className }: { className?: string }) {
  const { isHidden, toggle } = useHideAmounts();
  if (!isHidden) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Amounts hidden. Show amounts"
      className={cn(
        // The area to tap is bigger than the pill
        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e0059] px-3 text-xs font-medium text-[#FFFFFF] shadow-sm duration-200 animate-in fade-in before:absolute before:-inset-x-2 before:-bottom-3 before:-top-1 before:content-['']",
        className
      )}
    >
      <EyeOff aria-hidden className="h-3.5 w-3.5" />
      Amounts hidden
      <span aria-hidden>·</span>
      <span className="underline underline-offset-2">Show</span>
    </button>
  );
}
