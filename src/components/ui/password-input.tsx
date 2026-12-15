"use client";

import { useState, type ComponentProps, type KeyboardEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A password box with an eye button, and a word when Caps Lock is on */
export function PasswordInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "type" | "onKeyDown" | "onKeyUp" | "onBlur">) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  // A phone filling in the box sends keys without this function
  const readCaps = (e: KeyboardEvent) =>
    setCaps(
      typeof e.nativeEvent.getModifierState === "function" &&
        e.nativeEvent.getModifierState("CapsLock")
    );
  return (
    <div>
      <div className="relative">
        <Input
          {...props}
          type={visible ? "text" : "password"}
          onKeyDown={readCaps}
          onKeyUp={readCaps}
          onBlur={() => setCaps(false)}
          className={cn("pr-12", className)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#000000]/60 hover:text-[#000000]"
        >
          {visible ? (
            <EyeOff className="h-5 w-5" />
          ) : (
            <Eye className="h-5 w-5" />
          )}
        </button>
      </div>
      <Collapse open={caps}>
        <p role="status" className="pt-1.5 text-sm font-medium text-[#000000]">
          Caps Lock is on
        </p>
      </Collapse>
    </div>
  );
}
