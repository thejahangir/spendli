"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { ErrorNote } from "@/components/budgets/parts";
import { PROBLEMS } from "@/components/profile/alerts-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isOpenAsApp } from "@/lib/install";
import { notificationPermission } from "@/lib/native-notify";
import { usePhoneAlerts } from "@/lib/use-phone-alerts";

const ASK_AGAIN_AFTER = 7 * 24 * 60 * 60 * 1000;
const askedKey = (userId: string) => `spendli_alerts_asked_${userId}`;

function askedLately(userId: string) {
  try {
    const asked = Number(window.localStorage.getItem(askedKey(userId)));
    return Date.now() - asked < ASK_AGAIN_AFTER;
  } catch {
    // It could not be remembered, so better not to ask every time
    return true;
  }
}

function rememberAsked(userId: string) {
  try {
    window.localStorage.setItem(askedKey(userId), String(Date.now()));
  } catch {
    // See askedLately
  }
}

interface AlertsPromptProps {
  userId: string;
  householdId: string;
  /** Nothing else is going on, so the question is not in the way */
  quiet: boolean;
}

/**
 * Asks once in the installed app to turn on alerts, and again a week after
 * "Not now". Phones only show their own question after a tap, so it cannot
 * come up by itself while installing.
 */
export function AlertsPrompt({ userId, householdId, quiet }: AlertsPromptProps) {
  const { state, turnOn } = usePhoneAlerts(userId, householdId);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quiet || state !== "ask" || !isOpenAsApp() || askedLately(userId)) {
      return;
    }
    // After the opening screen has gone
    const timer = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(timer);
  }, [quiet, state, userId]);

  function close() {
    rememberAsked(userId);
    setOpen(false);
  }

  async function allow() {
    setSaving(true);
    setError(null);
    const problem = await turnOn();
    setSaving(false);
    // The phone's own question was closed without an answer
    if (!problem || notificationPermission() === "default") return close();
    setError(PROBLEMS[problem]);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent aria-describedby="alerts-prompt-text">
        <span
          aria-hidden
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]"
        >
          <BellRing className="h-6 w-6" />
        </span>
        <DialogHeader>
          <DialogTitle>Turn on alerts?</DialogTitle>
        </DialogHeader>
        <p
          id="alerts-prompt-text"
          className="mt-2 text-sm leading-relaxed text-[#000000]"
        >
          Spendli can tell you when a bill is due or your family adds something,
          even when the app is closed. If your phone asks, tap Allow.
        </p>
        {error && (
          <div className="mt-4">
            <ErrorNote text={error} />
          </div>
        )}
        <div className="mt-6 space-y-2">
          {state !== "blocked" && (
            <Button
              size="lg"
              className="w-full"
              disabled={saving}
              onClick={() => void allow()}
            >
              {saving ? "Please wait..." : "Turn on alerts"}
            </Button>
          )}
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            disabled={saving}
            onClick={close}
          >
            {error ? "Close" : "Not now"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
