"use client";

import { useId, useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import {
  EmailField,
  FieldError,
  focusField,
  useAuthCall,
  wrongBox,
} from "@/components/auth/parts";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { authErrorText } from "@/lib/auth-errors";
import { emailProblem } from "@/lib/email";
import type { LastLogin } from "@/lib/last-login";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  /** Who used this phone last, when that is who logs in now */
  last: LastLogin | null;
  email: string;
  onEmail: (email: string) => void;
  onNotMe: () => void;
  onForgot: () => void;
  /** The password is right, but the email is not confirmed yet */
  onNotConfirmed: (email: string) => void;
  onDone: () => void;
}

export function LoginForm({
  last,
  email,
  onEmail,
  onNotMe,
  onForgot,
  onNotConfirmed,
  onDone,
}: LoginFormProps) {
  const errorId = useId();
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, call } = useAuthCall();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // What the phone filled in by itself may not have reached the state
    const form = new FormData(e.currentTarget);
    const typed = {
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    };
    const badEmail = emailProblem(typed.email);
    const badPassword = typed.password ? null : "Please enter your password.";
    setEmailError(badEmail);
    setPasswordError(badPassword);
    setWrong(false);
    setError(null);
    if (badEmail || badPassword) {
      focusField(badEmail ? "email" : "password");
      return;
    }

    void call(
      () => createClient().auth.signInWithPassword(typed),
      (problem) => {
        if (!problem) return onDone();
        if (problem.code === "email_not_confirmed") {
          return onNotConfirmed(typed.email);
        }
        if (problem.code !== "invalid_credentials") {
          return setError(authErrorText(problem));
        }
        setWrong(true);
        setPasswordError(
          last
            ? "That password is not right. Please try again."
            : authErrorText(problem)
        );
        const box = document.getElementById("password");
        if (box instanceof HTMLInputElement) {
          box.focus();
          box.select();
        }
      }
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4 pt-5">
      {last ? (
        <div className="flex items-center gap-3 rounded-2xl border border-[#E6EAF0] p-3">
          <span
            aria-hidden
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#390099] text-lg font-medium text-[#FFFFFF]"
          >
            {last.name.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {last.name}
            </span>
            <span className="block truncate text-xs">{last.email}</span>
          </span>
          {/* Tells the phone whose password to fill in */}
          <input
            type="text"
            name="email"
            autoComplete="username"
            value={last.email}
            readOnly
            hidden
          />
          <button
            type="button"
            onClick={onNotMe}
            className="min-h-[44px] shrink-0 px-1 text-sm font-medium text-[#390099]"
          >
            Not you?
          </button>
        </div>
      ) : (
        <EmailField
          id="email"
          value={email}
          error={emailError}
          onChange={(value) => {
            onEmail(value);
            setEmailError(null);
          }}
        />
      )}

      <div className="relative">
        <Label htmlFor="password">Password</Label>
        <div className="relative mt-1.5">
          <Lock className="pointer-events-none absolute left-3.5 top-3.5 z-10 h-5 w-5 text-[#390099]" />
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? errorId : undefined}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordError(null);
            }}
            className={`pl-11 ${passwordError ? wrongBox : ""}`}
          />
        </div>
        <FieldError id={errorId}>{passwordError}</FieldError>
        {!wrong && (
          <button
            type="button"
            onClick={onForgot}
            className="absolute -top-3 right-0 min-h-[44px] pl-4 text-sm font-medium text-[#390099]"
          >
            Forgot password?
          </button>
        )}
        <Collapse open={wrong}>
          <button
            type="button"
            onClick={onForgot}
            className="mt-2 min-h-[44px] w-full rounded-xl bg-[#390099]/10 px-4 text-sm font-medium text-[#390099] dark:!bg-white/10"
          >
            Forgot password? Choose a new one
          </button>
        </Collapse>
      </div>

      <ErrorNote text={error} />
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Logging in..." : "Log In"}
      </Button>
    </form>
  );
}
