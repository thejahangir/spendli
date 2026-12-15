"use client";

import { Circle, CircleCheck } from "lucide-react";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

export const SHORTEST_PASSWORD = 6;

export interface NewPassword {
  first: string;
  again: string;
}

/** What is wrong with the new password, or null when it is fine */
export function passwordProblem({ first, again }: NewPassword): string | null {
  if (first.length < SHORTEST_PASSWORD) {
    return `The new password needs at least ${SHORTEST_PASSWORD} letters or numbers.`;
  }
  return first === again ? null : "The two new passwords are not the same.";
}

/** How long it has to be, ticked once it is */
export function PasswordHint({ password }: { password: string }) {
  const enough = password.length >= SHORTEST_PASSWORD;
  const Icon = enough ? CircleCheck : Circle;
  return (
    <p
      className={`mt-1.5 flex items-center gap-1.5 text-xs transition-colors ${
        enough ? "font-medium text-[#008000]" : "text-[#000000]"
      }`}
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0" />
      {enough
        ? "Long enough. Longer is even safer."
        : `At least ${SHORTEST_PASSWORD} letters or numbers`}
    </p>
  );
}

export function NewPasswordFields({
  value,
  onChange,
}: {
  value: NewPassword;
  onChange: (value: NewPassword) => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="new-password">New password</Label>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          value={value.first}
          onChange={(e) => onChange({ ...value, first: e.target.value })}
        />
        <PasswordHint password={value.first} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-password-again">New password again</Label>
        <PasswordInput
          id="new-password-again"
          autoComplete="new-password"
          value={value.again}
          onChange={(e) => onChange({ ...value, again: e.target.value })}
        />
      </div>
    </>
  );
}
