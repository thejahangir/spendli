"use client";

import { useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { FieldError, focusField, wrongBox } from "@/components/auth/parts";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { readPhone } from "@/lib/phone-number";
import { saveProfile } from "@/lib/profile-actions";
import type { Profile } from "@/types/database";

interface AboutYouScreenProps {
  profile: Profile;
  onDone: () => Promise<void>;
  onSignOut: () => void;
}

/** After the first login with Google, which does not tell the phone number */
export function AboutYouScreen({
  profile,
  onDone,
  onSignOut,
}: AboutYouScreenProps) {
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState("");
  const [wrong, setWrong] = useState<{ name?: string; phone?: string }>({});
  const { saving, error, save } = useSaving(
    "Could not save this. Check your internet and try again."
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const fullPhone = readPhone(phone);
    const found = {
      name: name.trim() ? undefined : "Please enter your name.",
      phone: fullPhone
        ? undefined
        : "Please enter all 10 numbers. For another country, start with +.",
    };
    setWrong(found);
    if (found.name || found.phone) {
      focusField(found.name ? "your-name" : "your-phone");
      return;
    }
    const ok = await save(() =>
      saveProfile(profile.id, {
        full_name: name.trim(),
        phone_number: fullPhone,
      })
    );
    if (ok) await onDone();
  }

  return (
    <AuthLayout title="Almost ready">
      <form noValidate onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="your-name">Your name</Label>
          <Input
            id="your-name"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={60}
            value={name}
            aria-invalid={Boolean(wrong.name)}
            aria-describedby="your-name-error"
            onChange={(e) => {
              setName(e.target.value);
              setWrong((now) => ({ ...now, name: undefined }));
            }}
            className={`mt-1.5 ${wrong.name ? wrongBox : ""}`}
          />
          <FieldError id="your-name-error">{wrong.name}</FieldError>
        </div>
        <div>
          <Label htmlFor="your-phone">WhatsApp number</Label>
          <div className="mt-1.5">
            <PhoneInput
              id="your-phone"
              value={phone}
              aria-invalid={Boolean(wrong.phone)}
              aria-describedby="your-phone-error"
              onChange={(text) => {
                setPhone(text);
                setWrong((now) => ({ ...now, phone: undefined }));
              }}
              className={wrong.phone ? wrongBox : ""}
            />
          </div>
          <FieldError id="your-phone-error">{wrong.phone}</FieldError>
          <p className="mt-1.5 text-xs">
            Your family uses this to call or message you.
          </p>
        </div>
        <ErrorNote text={error} />
        <Button type="submit" size="lg" className="w-full" disabled={saving}>
          {saving ? "Saving..." : "Next"}
        </Button>
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[44px] w-full text-sm font-medium text-[#390099]"
        >
          Log Out
        </button>
      </form>
    </AuthLayout>
  );
}
