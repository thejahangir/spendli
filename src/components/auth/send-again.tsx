"use client";

import { useEffect, useState } from "react";
import { useAuthCall } from "@/components/auth/parts";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { authErrorText } from "@/lib/auth-errors";

const WAIT_SECONDS = 60;

interface SendAgainProps {
  /** False when it was sent earlier, so another can go out at once */
  justNow: boolean;
  send: () => Promise<{ error: { code?: string; message?: string } | null }>;
  onSent?: () => void;
}

/** Sends another email or SMS, at most once a minute */
export function SendAgain({ justNow, send, onSent }: SendAgainProps) {
  const [wait, setWait] = useState(justNow ? WAIT_SECONDS : 0);
  const [again, setAgain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, call } = useAuthCall();

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function sendAgain() {
    setError(null);
    setAgain(false);
    void call(send, (problem) => {
      if (problem) return setError(authErrorText(problem));
      setAgain(true);
      setWait(WAIT_SECONDS);
      onSent?.();
    });
  }

  return (
    <div className="space-y-3">
      {again && (
        <p role="status" className="text-sm font-medium text-[#008000]">
          Sent again just now.
        </p>
      )}
      <ErrorNote text={error} />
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
    </div>
  );
}
