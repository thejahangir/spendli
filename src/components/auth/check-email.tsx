"use client";

import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { sendResetEmail } from "@/components/auth/forgot-form";
import { useAuthCall } from "@/components/auth/parts";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { authErrorText } from "@/lib/auth-errors";
import { createClient } from "@/lib/supabase/client";

const WAIT_SECONDS = 60;

const linkClass = "min-h-[44px] w-full text-sm font-medium text-[#390099]";

export interface SentEmail {
  kind: "confirm" | "reset";
  email: string;
  /** False when it was sent earlier, so another can go out at once */
  justNow: boolean;
}

interface CheckEmailProps {
  sent: SentEmail;
  onChangeEmail: () => void;
  onLogIn: () => void;
  onDone: () => void;
}

/** Waiting for someone to open a link in their email */
export function CheckEmail({
  sent: { kind, email, justNow },
  onChangeEmail,
  onLogIn,
  onDone,
}: CheckEmailProps) {
  const [wait, setWait] = useState(justNow ? WAIT_SECONDS : 0);
  const [again, setAgain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, call } = useAuthCall();

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Back from the email: the link may have logged them in on another page
  useEffect(() => {
    if (kind !== "confirm") return;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await createClient().auth.getSession();
      if (data.session) onDone();
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [kind, onDone]);

  function sendAgain() {
    setError(null);
    setAgain(false);
    void call(
      () =>
        kind === "reset"
          ? sendResetEmail(email)
          : createClient().auth.resend({ type: "signup", email }),
      (problem) => {
        if (problem) return setError(authErrorText(problem));
        setAgain(true);
        setWait(WAIT_SECONDS);
      }
    );
  }

  return (
    <div className="space-y-4 text-center">
      <MailCheck className="mx-auto h-12 w-12 text-[#390099]" />
      <div role="status" className="space-y-2 text-sm">
        <p>
          {kind === "reset"
            ? "If this email has a Spendli account, a link is on its way to"
            : justNow
              ? "Your account is almost ready. Open the link we sent to"
              : "Please confirm your email first. Open the link we sent to"}
        </p>
        <p className="break-all text-base font-medium">{email}</p>
        <p>
          {kind === "reset" && "Open it on this same phone. "}
          Not there? Please also look in your spam folder.
        </p>
        {again && (
          <p className="font-medium text-[#008000]">Sent again just now.</p>
        )}
      </div>
      <ErrorNote text={error} />
      {kind === "confirm" && (
        <Button type="button" size="lg" className="w-full" onClick={onLogIn}>
          I Opened the Link. Log In
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={busy || wait > 0}
        onClick={sendAgain}
      >
        {busy
          ? "Sending..."
          : wait > 0
            ? `Send Again in ${wait} seconds`
            : "Send Again"}
      </Button>
      <div>
        <button type="button" onClick={onChangeEmail} className={linkClass}>
          Wrong email? Change it
        </button>
        {kind === "reset" && (
          <button type="button" onClick={onLogIn} className={linkClass}>
            Back to Log In
          </button>
        )}
      </div>
    </div>
  );
}
