"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { MailCheck, MessageSquareText } from "lucide-react";
import { sendResetCode } from "@/components/auth/forgot-form";
import {
  FieldError,
  focusField,
  useAuthCall,
  wrongBox,
} from "@/components/auth/parts";
import { SendAgain } from "@/components/auth/send-again";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorText } from "@/lib/auth-errors";
import { isPhoneLogin, showLogin } from "@/lib/login-id";
import { createClient } from "@/lib/supabase/client";

const CODE_LENGTH = 6;
const BOX = "one-time-code";
const linkClass = "min-h-[44px] w-full text-sm font-medium text-[#390099]";

export interface SentCode {
  /** For a new account, or to choose a new password (by phone only) */
  kind: "confirm" | "reset";
  login: string;
  /** False when it was sent earlier, so another can go out at once */
  justNow: boolean;
}

interface EnterCodeProps {
  sent: SentCode;
  onChangeLogin: () => void;
  /** The code was right, and the person is logged in now */
  onDone: () => void;
}

const checkCode = (login: string, token: string) =>
  createClient().auth.verifyOtp(
    isPhoneLogin(login)
      ? { phone: login, token, type: "sms" }
      : { email: login, token, type: "email" }
  );

const sendCode = ({ kind, login }: SentCode) => {
  if (kind === "reset") return sendResetCode(login);
  return createClient().auth.resend(
    isPhoneLogin(login)
      ? { type: "sms", phone: login }
      : { type: "signup", email: login }
  );
};

/** The 6 numbers that came by email or SMS */
export function EnterCode({ sent, onChangeLogin, onDone }: EnterCodeProps) {
  const { kind, login, justNow } = sent;
  const byPhone = isPhoneLogin(login);
  const errorId = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, call } = useAuthCall();

  useEffect(() => focusField(BOX), []);

  function check(token: string) {
    if (token.length < CODE_LENGTH) {
      setError(`Please enter all ${CODE_LENGTH} numbers.`);
      focusField(BOX);
      return;
    }
    setError(null);
    void call(
      () => checkCode(login, token),
      (problem) => {
        if (!problem) return onDone();
        setError(authErrorText(problem));
        const box = document.getElementById(BOX);
        if (box instanceof HTMLInputElement) {
          box.focus();
          box.select();
        }
      }
    );
  }

  function type(text: string) {
    const next = text.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(next);
    setError(null);
    // The last number was typed, pasted or filled in by the phone
    if (next.length === CODE_LENGTH && next !== code) check(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    check(code);
  }

  const Icon = byPhone ? MessageSquareText : MailCheck;
  return (
    <div className="space-y-4 text-center">
      <Icon className="mx-auto h-12 w-12 text-[#390099]" />
      <div className="space-y-2 text-sm">
        <p>
          {kind === "reset"
            ? "If this number has a Spendli account, a code is on its way by SMS to"
            : justNow
              ? `Enter the ${CODE_LENGTH} numbers we sent ${byPhone ? "by SMS" : "by email"} to`
              : `Your account needs one more step. Enter the ${CODE_LENGTH} numbers we sent to`}
        </p>
        <p className="break-all text-base font-medium">{showLogin(login)}</p>
        <p>
          {justNow
            ? byPhone
              ? "It can take a minute to arrive."
              : "Not there? Please also look in your spam folder."
            : "Is the code old or lost? Tap Send Again for a new one."}
        </p>
      </div>
      <form noValidate onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor={BOX} className="sr-only">
            Code with {CODE_LENGTH} numbers
          </Label>
          <Input
            id={BOX}
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            value={code}
            readOnly={busy}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => type(e.target.value)}
            className={`h-14 text-center text-2xl font-medium tabular-nums tracking-[0.4em] ${
              error ? wrongBox : ""
            }`}
          />
          <FieldError id={errorId}>{error}</FieldError>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? "Checking..." : "Confirm"}
        </Button>
      </form>
      <SendAgain
        justNow={justNow}
        send={() => sendCode(sent)}
        onSent={() => {
          // The old code does not work any more
          setCode("");
          setError(null);
          focusField(BOX);
        }}
      />
      <button type="button" onClick={onChangeLogin} className={linkClass}>
        {byPhone ? "Wrong number? Change it" : "Wrong email? Change it"}
      </button>
    </div>
  );
}
