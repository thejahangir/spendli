"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Clock,
  Lock,
  LogOut,
  Moon,
  Save,
  Sun,
  Trash2,
  Users,
} from "lucide-react";
import type { Household, Profile } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import { ChangePasswordModal } from "@/components/change-password-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ProfileViewProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  onRefresh: () => Promise<void>;
  onSignOut?: () => Promise<void>;
}

export function ProfileView({
  profile,
  household,
  members,
  onRefresh,
  onSignOut,
}: ProfileViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phoneNumber, setPhoneNumber] = useState(profile.phone_number || "");
  const [sundayBriefTime, setSundayBriefTime] = useState(
    profile.sunday_brief_time || "17:00"
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Profile | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("spendli_theme");
    setTheme(saved === "dark" ? "dark" : "light");

    if (!profile.sunday_brief_time) {
      const localTime = window.localStorage.getItem(
        `spendli_sunday_brief_time_${profile.id}`
      );
      if (localTime && /^\d{2}:\d{2}$/.test(localTime)) {
        setSundayBriefTime(localTime);
      }
    }
  }, [profile.id, profile.sunday_brief_time]);

  function handleThemeChange(next: "light" | "dark") {
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    if (typeof window !== "undefined") {
      window.localStorage.setItem("spendli_theme", next);
    }
  }

  const initial = (profile.full_name || "F").trim().charAt(0).toUpperCase();

  async function resizeToAvatarDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Canvas unavailable"));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Could not read image"));
      };
      img.src = objectUrl;
    });
  }

  async function handlePhotoUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${profile.id}/avatar-${Date.now()}.${ext}`;
      let nextAvatarUrl = "";

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (!uploadErr) {
        const { data: pubData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);
        nextAvatarUrl = pubData.publicUrl;
      } else {
        // Fallback when 'avatars' storage bucket hasn't been created yet
        nextAvatarUrl = await resizeToAvatarDataUrl(file);
      }

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({ avatar_url: nextAvatarUrl })
        .eq("id", profile.id);

      if (updateErr) {
        setError(updateErr.message);
        return;
      }

      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload profile photo."
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) return;

    setSavingProfile(true);
    setSavedNotice(false);
    try {
      const normalizedBriefTime = /^\d{2}:\d{2}$/.test(sundayBriefTime)
        ? sundayBriefTime
        : "17:00";

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `spendli_sunday_brief_time_${profile.id}`,
          normalizedBriefTime
        );
      }

      const supabase = createClient();
      const { error: updErr } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone_number: phoneNumber.trim() || null,
          sunday_brief_time: normalizedBriefTime,
        })
        .eq("id", profile.id);

      if (updErr) {
        // Fallback if migration 010's sunday_brief_time column hasn't been added yet
        if (/sunday_brief_time/i.test(updErr.message)) {
          const { error: fallbackErr } = await supabase
            .from("profiles")
            .update({
              full_name: fullName.trim(),
              phone_number: phoneNumber.trim() || null,
            })
            .eq("id", profile.id);
          if (fallbackErr) {
            setError(fallbackErr.message);
            return;
          }
        } else {
          setError(updErr.message);
          return;
        }
      }

      setSavedNotice(true);
      await onRefresh();
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRemoveMember(member: Profile) {
    setError(null);
    setRemovingId(member.id);
    try {
      const supabase = createClient();
      const { error: rpcErr } = await supabase.rpc("remove_household_member", {
        target_user_id: member.id,
      });

      if (rpcErr) {
        setError(
          rpcErr.message ||
            "Could not remove member. Make sure SQL migration 005_avatars_and_member_removal.sql has been run."
        );
        return;
      }

      setConfirmRemove(null);
      await onRefresh();
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">My Profile</h2>
        <p className="text-sm font-normal text-[#000000]">
          Update your photo, app theme, and family members
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Minimal Profile Card: Hero Avatar + Details + Theme + Security */}
        <Card className="lg:col-span-5">
          <CardHeader className="hidden lg:flex">
            <CardTitle>Profile Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 px-4 pb-5 pt-5 sm:px-6 sm:pb-6 sm:pt-6 lg:pt-0">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
            />

            {/* Mobile Centered Avatar Hero */}
            <div className="flex flex-col items-center text-center sm:hidden">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileRef.current?.click()}
                aria-label="Upload profile photo"
                className="group relative"
              >
                {profile.avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="h-24 w-24 rounded-full border-2 border-[#390099]/25 object-cover shadow-sm"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#390099] text-3xl font-medium text-[#FFFFFF] shadow-sm">
                    {initial}
                  </div>
                )}
                <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFFFFF] bg-[#390099] text-[#FFFFFF] shadow-md">
                  <Camera className="h-4 w-4" />
                </span>
              </button>

              <h3 className="mt-3 text-lg font-medium text-[#000000]">
                {profile.full_name || "Family Member"}
              </h3>
              <span className="mt-1 inline-flex items-center rounded-full bg-[#390099]/10 px-3 py-0.5 text-xs font-medium text-[#390099]">
                {household.name}
              </span>
              {uploadingPhoto && (
                <p className="mt-1.5 text-xs font-normal text-[#390099]">
                  Uploading photo...
                </p>
              )}
            </div>

            {/* Tablet/Desktop Horizontal Avatar Row */}
            <div className="hidden items-center gap-4 sm:flex">
              {profile.avatar_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-20 w-20 shrink-0 rounded-full border border-[#E5E7EB] object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#390099] text-2xl font-medium text-[#FFFFFF]">
                  {initial}
                </div>
              )}

              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  disabled={uploadingPhoto}
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera className="h-4 w-4 text-[#390099]" />
                  {uploadingPhoto ? "Uploading..." : "Upload Photo"}
                </Button>
                <p className="text-xs font-normal text-[#000000]">
                  Home: {household.name}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveDetails} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profileName">Your Name</Label>
                <Input
                  id="profileName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profilePhone">WhatsApp Number</Label>
                <Input
                  id="profilePhone"
                  type="tel"
                  inputMode="tel"
                  placeholder="e.g. +91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>

              <div className="space-y-2 border-t border-dashed border-[#DFE3E8] pt-3">
                <Label
                  htmlFor="sundayBriefTime"
                  className="flex items-center gap-1.5"
                >
                  <Clock className="h-4 w-4 text-[#1e96fc]" />
                  Sunday Brief Display Time
                </Label>
                <Input
                  id="sundayBriefTime"
                  type="time"
                  value={sundayBriefTime}
                  onChange={(e) => setSundayBriefTime(e.target.value)}
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { value: "09:00", label: "9:00 AM" },
                    { value: "12:00", label: "12:00 PM" },
                    { value: "17:00", label: "5:00 PM" },
                    { value: "20:00", label: "8:00 PM" },
                  ].map((preset) => {
                    const active = sundayBriefTime === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setSundayBriefTime(preset.value)}
                        className={`h-8 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                          active
                            ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                            : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] font-normal text-[#000000]/70">
                  On Sundays, your 60-second brief banner appears from this time
                  onward.
                </p>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={savingProfile}
              >
                {savedNotice ? (
                  <>
                    <Check className="h-4 w-4" />
                    Saved!
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {savingProfile ? "Saving..." : "Save Profile"}
                  </>
                )}
              </Button>
            </form>

            {/* Segmented Theme Selection (Light / Dark Mode) */}
            <div className="space-y-2 border-t border-dashed border-[#DFE3E8] pt-4">
              <Label>App Theme</Label>
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-1.5">
                <button
                  type="button"
                  onClick={() => handleThemeChange("light")}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium transition-all sm:text-sm ${
                    theme === "light"
                      ? "bg-[#FFFFFF] text-[#390099] shadow-sm"
                      : "bg-transparent text-[#000000] hover:bg-[#FFFFFF]/60"
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  Light Mode
                </button>
                <button
                  type="button"
                  onClick={() => handleThemeChange("dark")}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium transition-all sm:text-sm ${
                    theme === "dark"
                      ? "bg-[#390099] text-[#FFFFFF] shadow-sm"
                      : "bg-transparent text-[#000000] hover:bg-[#FFFFFF]/60"
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  Dark Mode
                </button>
              </div>
            </div>

            {/* Password Change Action */}
            <div className="border-t border-dashed border-[#DFE3E8] pt-4">
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={() => setPasswordOpen(true)}
                className="h-11 w-full"
              >
                <Lock className="h-4 w-4 shrink-0 text-[#390099]" />
                Change Password
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Family Members Added + Remove Member */}
        <Card className="lg:col-span-7">
          <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#390099]" />
              Family Members ({members.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
            <div className="space-y-2.5 sm:space-y-0 sm:divide-y sm:divide-dashed sm:divide-[#919EAB]/25">
              {members.map((member) => {
                const isMe = member.id === profile.id;
                const memberInitial = (member.full_name || "F")
                  .trim()
                  .charAt(0)
                  .toUpperCase();
                const isConfirming = confirmRemove?.id === member.id;

                return (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 sm:py-3.5 sm:first:pt-1 sm:last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {member.avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={member.avatar_url}
                          alt={member.full_name}
                          className="h-11 w-11 shrink-0 rounded-full border border-[#E5E7EB] object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#390099]/15 text-base font-medium text-[#390099]">
                          {memberInitial}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-[#000000]">
                            {member.full_name || "Family Member"}
                          </p>
                          {isMe && (
                            <span className="shrink-0 rounded-full bg-[#390099]/10 px-2 py-0.5 text-[10px] font-medium text-[#390099]">
                              You
                            </span>
                          )}
                        </div>
                        {member.phone_number && (
                          <p className="truncate text-xs font-normal text-[#9e0059]">
                            {member.phone_number}
                          </p>
                        )}
                      </div>
                    </div>

                    {!isMe && (
                      <div className="flex shrink-0 items-center gap-2">
                        {isConfirming ? (
                          <>
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={removingId === member.id}
                              onClick={() => handleRemoveMember(member)}
                            >
                              {removingId === member.id
                                ? "Removing..."
                                : "Confirm"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setConfirmRemove(null)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemove(member)}
                            aria-label={`Remove ${member.full_name}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#ff0054]/30 bg-[#FFFFFF] px-3 text-xs font-medium text-[#ff0054] transition-colors hover:bg-[#ff0054]/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {onSignOut && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onSignOut}
            className="w-full border-[#ff0054]/35 text-[#ff0054] hover:bg-[#ff0054]/5 sm:w-auto"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Logout
          </Button>
        </div>
      )}

      <ChangePasswordModal
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </div>
  );
}
