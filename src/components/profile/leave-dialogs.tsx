"use client";

import { useState, type ReactNode } from "react";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function Question({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4 text-sm text-[#000000]">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

interface LogOutDialogProps {
  unsaved: boolean;
  /** Spends that wait for the internet */
  waiting: number;
  /** False when it did not work */
  onLogOut: () => Promise<boolean>;
  onClose: () => void;
}

export function LogOutDialog({
  unsaved,
  waiting,
  onLogOut,
  onClose,
}: LogOutDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logOut() {
    setBusy(true);
    setError(null);
    if (await onLogOut()) {
      onClose();
      return;
    }
    setBusy(false);
    setError("Could not log out. Check your internet and try again.");
  }

  return (
    <Question
      title="Log out of this phone?"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p>
        {unsaved && "The changes you did not save will be lost. "}
        {waiting > 0 &&
          `${waiting === 1 ? "1 spend is" : `${waiting} spends are`} still waiting for the internet. They are saved only after you log in on this phone again. `}
        Family alerts will stop here too. Your other phones stay logged in.
      </p>
      <ErrorNote text={error} />
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          Stay
        </Button>
        <Button type="button" variant="danger" disabled={busy} onClick={logOut}>
          {busy ? "Logging out..." : "Log Out"}
        </Button>
      </div>
    </Question>
  );
}

export function UnsavedDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Question title="Your changes are not saved" onClose={onStay}>
      <p>Go back to save them, or leave without saving.</p>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" onClick={onLeave}>
          Do Not Save
        </Button>
        <Button type="button" onClick={onStay}>
          Go Back
        </Button>
      </div>
    </Question>
  );
}
