"use client";

import { useId, useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { GoogleButton } from "@/components/auth/google-button";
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
import type { LastLogin } from "@/lib/last-login";
import {
  isPhoneLogin,
  loginKey,
  readLogin,
  showLogin,
  useLoginWays,
} from "@/lib/login-id";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  /** Who used this phone last, when that is who logs in now */
  last: LastLogin | null;
  email: string;
  onEmail: (email: string) => void;
  onNotMe: () => void;
  onForgot: () => void;
  /** The password is right, but the code was never entered */
  onNotConfirmed: (login: string) => void;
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
  const ways = useLoginWays();
  const phoneReady = ways !== null && ways !== "failed" && ways.phone;
  const withGoogle = ways !== null && ways !== "failed" && ways.google;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // What the phone filled in by itself may not have reached the state
    const form = new FormData(e.currentTarget);
    const typed = String(form.get("email") ?? "");
    const typedPassword = String(form.get("password") ?? "");
    const { login, problem: badEmail } = readLogin(
      typed,
      phoneReady || Boolean(last && isPhoneLogin(last.login))
    );
    const badPassword = typedPassword ? null : "Please enter your password.";
    setEmailError(badEmail);
    setPasswordError(badPassword);
    setWrong(false);
    setError(null);
    if (login === null || badPassword) {
      focusField(badEmail ? "email" : "password");
      return;
    }

    void call(
      () => createClient().auth.signInWithPassword({
          ...loginKey(login),
          password: typedPassword,
        }),
      (problem) => {
        if (!problem) return onDone();
        if (/^(email|phone)_not_confirmed$/.test(problem.code ?? "")) {
          return onNotConfirmed(login);
        }
        if (problem.code !== "invalid_credentials") {
          return setError(authErrorText(problem));
        }
        setWrong(true);
        setPasswordError(
          last
            ? "That password is not right. Please try again."
            : isPhoneLogin(login)
              ? "That number or password is not right. Please try again."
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
      {withGoogle && !last && (
        <>
          <GoogleButton />
          <p className="flex items-center gap-3 text-sm before:h-px before:flex-1 before:bg-[#D1D5DB] after:h-px after:flex-1 after:bg-[#D1D5DB]">
            or use your email
          </p>
        </>
      )}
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
            <span className="block truncate text-xs">{showLogin(last.login)}</span>
          </span>
          {/* Tells the phone whose password to fill in */}
          <input
            type="text"
            name="email"
            autoComplete="username"
            value={last.login}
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
          orPhone={phoneReady}
          onChange={(value) => {
            onEmail(value);
            setEmailError(null);
          }}
        />
      )}

      {last?.google && <GoogleButton />}
      {!last?.google && (
        <>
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
        </>
      )}
    </form>
  );
}
