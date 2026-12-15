"use client";

import { useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import {
  NewPasswordFields,
  passwordProblem,
} from "@/components/profile/new-password-fields";
import { Button } from "@/components/ui/button";
import { saveNewPassword } from "@/lib/profile-actions";

/** Opened from the "Forgot password" email */
export function ResetPasswordScreen({ onDone }: { onDone: () => void }) {
  const [next, setNext] = useState({ first: "", again: "" });
  const { saving, error, setError, save } = useSaving(
    "Could not save the password. Check your internet and try again."
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (problem) {
      setError(problem);
      return;
    }
    const ok = await save(async () => {
      await saveNewPassword(next.first);
    });
    if (ok) onDone();
  }

  return (
    <AuthLayout title="Choose a new password">
      <form noValidate onSubmit={submit} className="space-y-4">
        <NewPasswordFields
          value={next}
          onChange={(value) => {
            setNext(value);
            setError(null);
          }}
        />
        <ErrorNote text={error} />
        <Button type="submit" size="lg" className="w-full" disabled={saving}>
          {saving ? "Saving..." : "Save and Open Spendli"}
        </Button>
      </form>
    </AuthLayout>
  );
}
