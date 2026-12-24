"use client";

import { useState, type FormEvent } from "react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { deleteMyAccount } from "@/lib/profile-actions";

interface DeleteAccountDialogProps {
  userId: string;
  /** The email or mobile number they log in with */
  login: string;
  /** False for people who only use Google */
  withPassword: boolean;
  familyName: string;
  /** Nobody else is in the family, so the family's records go too */
  alone: boolean;
  onOpenReports: () => void;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}

/** Typed by people who have no password */
const WORD = "DELETE";

/** Deleting cannot be taken back, so it asks for the password */
export function DeleteAccountDialog({
  userId,
  login,
  withPassword,
  familyName,
  alone,
  onOpenReports,
  onClose,
  onDeleted,
}: DeleteAccountDialogProps) {
  const [password, setPassword] = useState("");
  const { saving, error, setError, save } = useSaving(
    "Your account is not deleted. Check your internet and try again."
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (withPassword ? !password : password.trim().toUpperCase() !== WORD) {
      setError(
        withPassword ? "Please enter your password." : `Please type ${WORD}.`
      );
      return;
    }
    if (await save(() => deleteMyAccount(userId, login, withPassword ? password : null))) {
      await onDeleted();
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          onSubmit={submit}
          className="mt-3 space-y-4 text-sm text-[#000000]"
        >
          <p className="font-medium">This cannot be undone. It deletes:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Your name, email, WhatsApp number and photo</li>
            <li>
              Every spend, list item and bill photo you added, also the private
              ones
            </li>
            {alone && (
              <li>All records of {familyName}, because nobody else is in it</li>
            )}
          </ul>
          {!alone && (
            <p>
              {familyName} keeps going without you. Your spends will be missing
              from its totals, also in past months.
            </p>
          )}
          <p>
            Want a copy first?{" "}
            <button
              type="button"
              disabled={saving}
              onClick={onOpenReports}
              className="min-h-[44px] font-medium text-[#390099] underline underline-offset-4"
            >
              Download it in Month Wise Summary
            </button>
          </p>
          <input
            type="text"
            name="email"
            autoComplete="username"
            value={login}
            readOnly
            hidden
          />
          <div className="space-y-1.5">
            <Label htmlFor="delete-password">
              {withPassword
                ? "Enter your password to go on"
                : `Type ${WORD} to go on`}
            </Label>
            {withPassword ? (
              <PasswordInput
                id="delete-password"
                autoComplete="current-password"
                value={password}
                disabled={saving}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
              />
            ) : (
              <Input
                id="delete-password"
                autoComplete="off"
                autoCapitalize="characters"
                value={password}
                disabled={saving}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
              />
            )}
          </div>
          <ErrorNote text={error} />
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Keep Account
            </Button>
            <Button type="submit" variant="danger" disabled={saving}>
              {saving ? "Deleting..." : "Delete Forever"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
