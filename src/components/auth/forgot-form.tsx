"use client";

import { useState, type FormEvent } from "react";
import { EmailField, focusField, useAuthCall } from "@/components/auth/parts";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { authErrorText } from "@/lib/auth-errors";
import { emailProblem } from "@/lib/email";
import { createClient } from "@/lib/supabase/client";

export const sendResetEmail = (email: string) =>
  createClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/?reset=1`,
  });

interface ForgotFormProps {
  email: string;
  /** The link in the last email did not work */
  linkFailed: boolean;
  onEmail: (email: string) => void;
  onSent: (email: string) => void;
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

  function submit(e: FormEvent) {
    e.preventDefault();
    const bad = emailProblem(email);
    setEmailError(bad);
    setError(null);
    if (bad) {
      focusField("forgot-email");
      return;
    }
    const address = email.trim();
    void call(
      () => sendResetEmail(address),
      (problem) =>
        problem ? setError(authErrorText(problem)) : onSent(address)
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <p className="text-sm">
        Enter the email you log in with. We send you a link to choose a new
        password.
      </p>
      <ErrorNote text={error} />
      <EmailField
        id="forgot-email"
        value={email}
        error={emailError}
        onChange={(value) => {
          onEmail(value);
          setEmailError(null);
        }}
      />
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Sending..." : "Send Me the Email"}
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
