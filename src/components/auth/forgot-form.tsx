"use client";

import { useState, type FormEvent } from "react";
import { EmailField, focusField, useAuthCall } from "@/components/auth/parts";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { authErrorText } from "@/lib/auth-errors";
import { isPhoneLogin, readLogin, usePhoneReady } from "@/lib/login-id";
import { createClient } from "@/lib/supabase/client";

export const sendResetEmail = (email: string) =>
  createClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/?reset=1`,
  });

/** By phone there is no link. The code logs the person in to choose one. */
export async function sendResetCode(phone: string) {
  const { error } = await createClient().auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  // No account with this number. Not said, just like with an email.
  return { error: error?.code === "otp_disabled" ? null : error };
}

interface ForgotFormProps {
  email: string;
  /** The link in the last email did not work */
  linkFailed: boolean;
  onEmail: (email: string) => void;
  /** The email or number it was sent to */
  onSent: (login: string) => void;
  onBack: () => void;
}

export function ForgotForm({
  email,
  linkFailed,
  onEmail,
  onSent,
  onBack,
}: ForgotFormProps) {
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    linkFailed
      ? "That link did not work or is too old. Ask for a new one here, and open it on this same phone."
      : null
  );
  const { busy, call } = useAuthCall();
  const phoneReady = usePhoneReady();

  function submit(e: FormEvent) {
    e.preventDefault();
    const { login, problem: bad } = readLogin(email, phoneReady);
    setEmailError(bad);
    setError(null);
    if (login === null) {
      focusField("forgot-email");
      return;
    }
    void call(
      () =>
        isPhoneLogin(login) ? sendResetCode(login) : sendResetEmail(login),
      (problem) => (problem ? setError(authErrorText(problem)) : onSent(login))
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <p className="text-sm">
        {phoneReady
          ? "Enter the email or mobile number you log in with. We send you a link by email, or a code by SMS, to choose a new password."
          : "Enter the email you log in with. We send you a link to choose a new password."}
      </p>
      <ErrorNote text={error} />
      <EmailField
        id="forgot-email"
        value={email}
        error={emailError}
        orPhone={phoneReady}
        onChange={(value) => {
          onEmail(value);
          setEmailError(null);
        }}
      />
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Sending..." : phoneReady ? "Send" : "Send Me the Email"}
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] w-full text-sm font-medium text-[#390099]"
      >
        Back to Log In
      </button>
    </form>
  );
}
