"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Mail } from "lucide-react";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { betterEmail } from "@/lib/email";

interface AuthError {
  code?: string;
  message?: string;
}

/** Runs one request at a time, then tells what went wrong, or null */
export function useAuthCall() {
  const [busy, setBusy] = useState(false);
  // State updates are too slow to stop a double tap
  const busyRef = useRef(false);

  async function call(
    work: () => Promise<{ error: AuthError | null }>,
    done: (error: AuthError | null) => void
  ) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    let error: AuthError | null;
    try {
      error = (await work()).error;
    } catch (problem) {
      error = problem as AuthError;
    }
    busyRef.current = false;
    setBusy(false);
    done(error);
  }

  return { busy, call };
}

export function focusField(id: string) {
  document.getElementById(id)?.focus({ preventScroll: true });
}

/** Opens smoothly under a box when something is wrong with it */
export function FieldError({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <Collapse open={Boolean(children)}>
      <p
        id={id}
        role="alert"
        className="pt-1.5 text-sm font-medium text-[#ff0054]"
      >
        {children}
      </p>
    </Collapse>
  );
}

export const wrongBox = "border-[#ff0054] dark:!border-[#ff0054]";

interface EmailFieldProps {
  id: string;
  value: string;
  error: string | null;
  /** A mobile number is fine too */
  orPhone?: boolean;
  onChange: (value: string) => void;
}

/** The email box, with one-tap help for "gmial.com" and the like */
export function EmailField({
  id,
  value,
  error,
  orPhone = false,
  onChange,
}: EmailFieldProps) {
  const errorId = useId();
  // Only after leaving the box, not while still typing
  const [better, setBetter] = useState<string | null>(null);

  return (
    <div>
      <Label htmlFor={id}>{orPhone ? "Email or mobile number" : "Email"}</Label>
      <div className="relative mt-1.5">
        <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#390099]" />
        <Input
          id={id}
          name="email"
          type={orPhone ? "text" : "email"}
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={
            orPhone ? "Email or 98765 43210" : "e.g. anita@gmail.com"
          }
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            onChange(e.target.value);
            setBetter(null);
          }}
          onBlur={() => setBetter(betterEmail(value))}
          className={`pl-11 ${error ? wrongBox : ""}`}
        />
      </div>
      <FieldError id={errorId}>{error}</FieldError>
      <Collapse open={Boolean(better)}>
        <button
          type="button"
          onClick={() => {
            if (better) onChange(better);
            setBetter(null);
          }}
          className="min-h-[44px] break-all text-left text-sm text-[#000000]"
        >
          Did you mean{" "}
          <span className="font-medium text-[#390099] underline">{better}</span>
          ?
        </button>
      </Collapse>
    </div>
  );
}
