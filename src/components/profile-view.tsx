"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Check,
  ChevronRight,
  Lock,
  LogOut,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  Users,
} from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { ChangePasswordModal } from "@/components/change-password-modal";
import { AlertsCard } from "@/components/profile/alerts-card";
import { DeleteAccountDialog } from "@/components/profile/delete-account-dialog";
import { PhotoHeader } from "@/components/profile/photo-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { SelectMenu } from "@/components/ui/select-menu";
import { Switch } from "@/components/ui/switch";
import {
  saveAskLanguage,
  useAskLanguage,
} from "@/lib/ask-spendli/language-choice";
import { ASK_LANGUAGES } from "@/lib/ask-spendli/languages";
import { readStartHidden, saveStartHidden } from "@/lib/hide-amounts";
import { hasPassword, loginOf, showLogin } from "@/lib/login-id";
import { phoneForBox, readPhone } from "@/lib/phone-number";
import { saveProfile } from "@/lib/profile-actions";
import { createClient } from "@/lib/supabase/client";
import { readLook, saveLook, type Look } from "@/lib/theme";
import type { Household, Profile } from "@/types/database";

interface ProfileViewProps {
  profile: Profile;
  household: Household;
  /** Told when something typed here is not saved yet */
  onUnsaved: (unsaved: boolean) => void;
  onOpenFamily: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  /** Nobody else is in the family */
  alone: boolean;
  onOpenReports: () => void;
  onDeleted: () => Promise<void>;
}

const LOOKS = [
  { look: "light", label: "Light", Icon: Sun },
  { look: "dark", label: "Dark", Icon: Moon },
  { look: "phone", label: "Same as phone", Icon: Smartphone },
] as const;

const rowClass =
  "flex min-h-[52px] w-full items-center gap-3 text-left text-sm font-medium text-[#000000]";

export function ProfileView({
  profile,
  household,
  onUnsaved,
  onOpenFamily,
  onRefresh,
  onSignOut,
  alone,
  onOpenReports,
  onDeleted,
}: ProfileViewProps) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [login, setLogin] = useState("");
  const [withPassword, setWithPassword] = useState(true);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        if (!session) return;
        setLogin(loginOf(session.user));
        setWithPassword(hasPassword(session.user));
      });
  }, []);

  return (
    <div className="max-w-2xl space-y-4 sm:space-y-6">
      <h2 className="text-xl font-medium text-[#000000] md:hidden">
        My Profile
      </h2>

      <AboutYou profile={profile} onUnsaved={onUnsaved} onRefresh={onRefresh}>
        <button
          type="button"
          onClick={onOpenFamily}
          className={`${rowClass} border-t border-dashed border-[#DFE3E8] pt-3`}
        >
          <Users className="h-5 w-5 shrink-0 text-[#390099]" />
          <span className="min-w-0 flex-1">
            <span className="block break-words">{household.name}</span>
            <span className="block text-xs font-normal text-[#000000]/75">
              {profile.is_head
                ? "My family. You are a family head."
                : "My family"}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
        </button>
      </AboutYou>

      <AlertsCard profile={profile} household={household} onRefresh={onRefresh} />
      <LookCard />

      <Card>
        <CardHeader className="pb-2 sm:pb-2">
          <CardTitle>Your account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {login && (
            <p className="pb-2 text-sm text-[#000000]">
              You log in with {!withPassword && "Google, as "}
              <span className="break-all font-medium">{showLogin(login)}</span>
            </p>
          )}
          {withPassword && (
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className={rowClass}
            >
              <Lock className="h-5 w-5 shrink-0 text-[#390099]" />
              <span className="flex-1">Change password</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
            </button>
          )}
          {login && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className={rowClass}
            >
              <Trash2 className="h-5 w-5 shrink-0 text-[#390099]" />
              <span className="flex-1">Delete my account</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 border-t border-dashed border-[#DFE3E8] text-sm font-medium text-[#ff0054]"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            Log out
          </button>
        </CardContent>
      </Card>

      <ChangePasswordModal open={passwordOpen} onOpenChange={setPasswordOpen} />
      {deleteOpen && (
        <DeleteAccountDialog
          userId={profile.id}
          login={login}
          withPassword={withPassword}
          familyName={household.name}
          alone={alone}
          onOpenReports={onOpenReports}
          onClose={() => setDeleteOpen(false)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

function AboutYou({
  profile,
  onUnsaved,
  onRefresh,
  children,
}: Pick<ProfileViewProps, "profile" | "onUnsaved" | "onRefresh"> & {
  children: ReactNode;
}) {
  // Null while nothing is typed, so a change from another phone shows up
  const [typedName, setTypedName] = useState<string | null>(null);
  const [typedPhone, setTypedPhone] = useState<string | null>(null);
  const { saving, error, setError, save } = useSaving(
    "Not saved. Check your internet and try again. What you typed is still here."
  );
  const [saved, setSaved] = useState(false);

  const savedPhone = phoneForBox(profile.phone_number);
  const name = typedName ?? profile.full_name;
  const phone = typedPhone ?? savedPhone;
  const nameChanged = name.trim() !== profile.full_name.trim();
  const phoneChanged = phone.trim() !== savedPhone.trim();
  const changed = nameChanged || phoneChanged;

  useEffect(() => {
    if (!changed) return;
    onUnsaved(true);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      onUnsaved(false);
      window.removeEventListener("beforeunload", warn);
    };
  }, [changed, onUnsaved]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  function forgetTyped() {
    setTypedName(null);
    setTypedPhone(null);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!changed) return;
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    const number = phone.trim() ? readPhone(phone) : null;
    if (phoneChanged && phone.trim() && !number) {
      setError(
        "This is not a full phone number. It needs 10 numbers. For another country, start with + and the country code."
      );
      return;
    }
    const ok = await save(() =>
      saveProfile(profile.id, {
        ...(nameChanged && { full_name: name.trim() }),
        ...(phoneChanged && { phone_number: number }),
      })
    );
    if (!ok) return;
    await onRefresh();
    forgetTyped();
    setSaved(true);
  }

  return (
    <Card>
      <PhotoHeader profile={profile} onRefresh={onRefresh} />
      <CardContent className="space-y-4 pt-5 sm:pt-5">
        <form id="about-you" noValidate onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="profileName">Your name</Label>
            <Input
              id="profileName"
              autoComplete="name"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setTypedName(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profilePhone">WhatsApp number</Label>
            <PhoneInput
              id="profilePhone"
              value={phone}
              onChange={(value) => {
                setTypedPhone(value);
                setError(null);
              }}
            />
            <p className="text-xs text-[#000000]/75">
              Your family uses this to call or message you.
            </p>
          </div>
        </form>
        <Collapse open={saved}>
          <p
            role="status"
            className="flex items-center gap-1.5 text-sm text-[#000000]"
          >
            <Check className="h-4 w-4 text-[#008000]" />
            Saved
          </p>
        </Collapse>
        {children}
      </CardContent>

      {/* Stays in view above the bottom menu, wherever the page is */}
      <Collapse
        open={changed}
        className="fixed inset-x-4 bottom-[108px] z-30 mx-auto max-w-md rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.28)] md:bottom-6"
      >
        <div className="space-y-3 p-3">
          <ErrorNote text={error} />
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={forgetTyped}
            >
              Cancel
            </Button>
            <Button type="submit" form="about-you" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </Collapse>
    </Card>
  );
}

function LookCard() {
  const [look, setLook] = useState<Look>(readLook);
  const [startHidden, setStartHidden] = useState(readStartHidden);
  const language = useAskLanguage();

  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-3">
        <CardTitle>How the app looks and talks</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="group"
          aria-label="Look"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-1.5"
        >
          {LOOKS.map(({ look: value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={look === value}
              onClick={() => {
                setLook(value);
                saveLook(value);
              }}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors ${
                look === value
                  ? "bg-[#9e0059] text-[#FFFFFF]"
                  : "text-[#000000] hover:bg-[#FFFFFF]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-[#000000]">
            Ask Spendli answers in
          </p>
          <SelectMenu
            ariaLabel="Ask Spendli language"
            value={language}
            options={ASK_LANGUAGES.map((l) => ({
              value: l.code as string,
              label: l.label,
              hint: l.name === "English" ? undefined : l.name,
            }))}
            onChange={saveAskLanguage}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#919EAB]/25 pt-4">
          <span className="min-w-0 text-sm text-[#000000]">
            <span className="block font-medium">Always start hidden</span>
            <span className="block text-xs text-[#000000]/75">
              Each time you open Spendli on this phone, amounts stay hidden until
              you tap Show
            </span>
          </span>
          <Switch
            aria-label="Always start hidden"
            checked={startHidden}
            onCheckedChange={(on) => {
              setStartHidden(on);
              saveStartHidden(on);
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
