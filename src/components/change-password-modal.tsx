"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { focusWindow } from "@/components/bills/bill-forms";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import {
  NewPasswordFields,
  passwordProblem,
} from "@/components/profile/new-password-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { loginOf } from "@/lib/login-id";
import { checkPassword, saveNewPassword } from "@/lib/profile-actions";
import { createClient } from "@/lib/supabase/client";

interface ChangePasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangePasswordModal({
  open,
  onOpenChange,
}: ChangePasswordModalProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
        </DialogHeader>
        <PasswordForm onBusy={setBusy} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PasswordForm({
  onBusy,
  onClose,
}: {
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [login, setLogin] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState({ first: "", again: "" });
  const [done, setDone] = useState<string | null>(null);
  const { saving, error, setError, save } = useSaving(
    "Could not change the password. Check your internet and try again."
  );

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) =>
        setLogin(data.session ? loginOf(data.session.user) : "")
      );
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = current
      ? passwordProblem(next)
      : "Please enter your current password.";
    if (problem) {
      setError(problem);
      return;
    }
    onBusy(true);
    await save(async () => {
      await checkPassword(login, current);
      const { othersOut } = await saveNewPassword(next.first);
      setDone(
        othersOut
          ? "Your other phones are being logged out. Use the new password there."
          : "Your other phones may still be logged in."
      );
    });
    onBusy(false);
  }

  if (done) {
    return (
      <div className="mt-3 space-y-4">
        <div role="status" className="space-y-1 text-sm text-[#000000]">
          <p className="flex items-center gap-2 text-base font-medium">
            <Check className="h-5 w-5 text-[#008000]" />
            Your password is changed
          </p>
          <p>{done}</p>
        </div>
        <Button type="button" size="lg" className="w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="mt-3 space-y-4">
      {/* So the phone remembers the new password for the right account */}
      <input
        type="text"
        name="email"
        autoComplete="username"
        value={login}
        readOnly
        hidden
      />
      <div className="space-y-1.5">
        <Label htmlFor="current-password">Current password</Label>
        <PasswordInput
          id="current-password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => {
            setCurrent(e.target.value);
            setError(null);
          }}
        />
        <p className="text-xs text-[#000000]/75">
          Forgot it? Log out, then tap &ldquo;Forgot password?&rdquo;.
        </p>
      </div>
      <NewPasswordFields
        value={next}
        onChange={(value) => {
          setNext(value);
          setError(null);
        }}
      />
      <p className="text-xs text-[#000000]/75">
        Your other phones will be logged out.
      </p>
      <ErrorNote text={error} />
      <Button type="submit" size="lg" className="w-full" disabled={saving}>
        {saving ? "Changing..." : "Change Password"}
      </Button>
    </form>
  );
}
