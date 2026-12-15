"use client";

import { useState } from "react";
import { Check, Copy, LogOut, MessageCircle, Phone, Save, Share2, Users } from "lucide-react";
import type { Expense, Household, Profile } from "@/types/database";
import { buildWhatsAppUrl, formatCurrency } from "@/lib/utils";
import { getAvatarTheme } from "@/lib/category-theme";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FamilyTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  monthExpenses: Expense[];
  monthLabel: string;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function FamilyTab({
  profile,
  household,
  members,
  monthExpenses,
  monthLabel,
  onRefresh,
  onSignOut,
}: FamilyTabProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [homeName, setHomeName] = useState(household.name);
  const [monthlyBudget, setMonthlyBudget] = useState(
    String(Math.round(Number(household.monthly_budget_limit || 0)))
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [myPhone, setMyPhone] = useState(profile.phone_number || "");
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneSaved, setPhoneSaved] = useState(false);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(household.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  }

  function handleWhatsAppInvite() {
    const text = `Join our family home "${household.name}" on Spendli!\n\nUse this 6-digit invite code: *${household.invite_code}*`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  function handleNudgeOnWhatsApp(member: Profile) {
    const firstName = (member.full_name || "there").split(" ")[0];
    const text = `Hey ${firstName}! If you bought anything for the house today, please log it on Spendli in 2 seconds.`;
    window.open(
      buildWhatsAppUrl(text, member.phone_number),
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleSaveMyPhone(e: React.FormEvent) {
    e.preventDefault();
    setSavingPhone(true);
    setPhoneSaved(false);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ phone_number: myPhone.trim() || null })
        .eq("id", profile.id);
      if (!error) {
        setPhoneSaved(true);
        await onRefresh();
        setTimeout(() => setPhoneSaved(false), 2500);
      }
    } finally {
      setSavingPhone(false);
    }
  }

  async function handleSaveHousehold(e: React.FormEvent) {
    e.preventDefault();
    if (!homeName.trim()) return;
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("households")
        .update({
          name: homeName.trim(),
          monthly_budget_limit: Math.max(0, Number(monthlyBudget) || 0),
        })
        .eq("id", household.id);

      if (!error) {
        setSavedNotice(true);
        await onRefresh();
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-medium text-[#000000]">Family</h2>
        <p className="text-sm font-normal text-[#000000]">
          Share your family code &amp; see everyone&apos;s monthly spends
        </p>
      </div>

      {/* Fluid 12-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Invite Code & Settings */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg font-medium">
                <Users className="h-5 w-5 text-[#390099]" />
                Invite Family Members
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm font-normal text-[#000000]/75">
                Share this 6-digit code so your family can share expenses in{" "}
                <span className="font-medium text-[#000000]">
                  {household.name}
                </span>
                :
              </p>

              <div className="rounded-2xl border border-dashed border-[#390099]/40 bg-[#F4F6F8] py-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wider text-[#390099]">
                  Family Invite Code
                </p>
                <p className="mt-1 text-3xl font-medium tracking-[0.25em] text-[#000000]">
                  {household.invite_code}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="green"
                  size="lg"
                  onClick={handleWhatsAppInvite}
                  className="w-full"
                >
                  <Share2 className="h-4 w-4" />
                  WhatsApp
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={handleCopyCode}
                  className="w-full"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-4 w-4 text-[#9e0059]" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy Code
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">
                Home Budget Settings
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveHousehold} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="homeName">Family Home Name</Label>
                  <Input
                    id="homeName"
                    value={homeName}
                    onChange={(e) => setHomeName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="homeBudget">
                    Monthly Household Budget (₹)
                  </Label>
                  <Input
                    id="homeBudget"
                    type="number"
                    inputMode="numeric"
                    value={monthlyBudget}
                    onChange={(e) => setMonthlyBudget(e.target.value)}
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="default"
                  size="lg"
                  className="w-full"
                  disabled={savingSettings}
                >
                  <Save className="h-4 w-4" />
                  {savedNotice
                    ? "Saved!"
                    : savingSettings
                    ? "Saving..."
                    : "Update Home Settings"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right 7 Cols: Members & Sign Out */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
              <div>
                <CardTitle>Family Members ({members.length})</CardTitle>
                <p className="text-xs font-normal text-[#000000]/65">
                  Monthly spends for {monthLabel}
                </p>
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
              <div className="space-y-2.5 sm:space-y-0 sm:divide-y sm:divide-dashed sm:divide-[#919EAB]/25">
                {members.map((member, idx) => {
                  const isMe = member.id === profile.id;
                  const avatarTheme = getAvatarTheme(idx);
                  const sharedTotal = monthExpenses
                    .filter((e) => e.user_id === member.id && !e.is_private)
                    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
                  const privateTotal = isMe
                    ? monthExpenses
                        .filter((e) => e.user_id === member.id && e.is_private)
                        .reduce((sum, e) => sum + Number(e.amount || 0), 0)
                    : 0;
                  const totalContribution = sharedTotal + privateTotal;
                  const initial = (member.full_name || "F")
                    .charAt(0)
                    .toUpperCase();

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 sm:py-4 sm:first:pt-1 sm:last:pb-1"
                    >
                      <div className="flex items-center justify-between gap-3 sm:flex-1">
                        <div className="flex min-w-0 items-center gap-3">
                          {member.avatar_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={member.avatar_url}
                              alt={member.full_name}
                              className="h-11 w-11 shrink-0 rounded-full border border-[#DFE3E8] object-cover"
                            />
                          ) : (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-medium ring-1 ${avatarTheme}`}
                            >
                              {initial}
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
                            {isMe && privateTotal > 0 ? (
                              <p className="truncate text-xs font-normal text-[#000000]/75">
                                Shared {formatCurrency(sharedTotal)} • Private{" "}
                                {formatCurrency(privateTotal)}
                              </p>
                            ) : member.phone_number ? (
                              <p className="truncate text-xs font-normal text-[#9e0059]">
                                {member.phone_number}
                              </p>
                            ) : (
                              <p className="text-xs font-normal text-[#000000]/65">
                                {isMe ? "Your spends" : "Family member"}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-[11px] font-normal text-[#000000]/65 sm:text-xs">
                            {isMe ? "Your Total" : "Shared Total"}
                          </p>
                          <p className="text-base font-medium tabular-nums text-[#000000]">
                            {formatCurrency(totalContribution)}
                          </p>
                        </div>
                      </div>

                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => handleNudgeOnWhatsApp(member)}
                          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#9e0059]/35 bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#9e0059] transition-colors hover:bg-[#9e0059]/10 sm:h-9 sm:w-auto"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Remind on WhatsApp
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg font-medium">
                <Phone className="h-5 w-5 text-[#9e0059]" />
                Your WhatsApp Number
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSaveMyPhone}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="myPhone">Phone Number</Label>
                  <Input
                    id="myPhone"
                    type="tel"
                    inputMode="tel"
                    placeholder="e.g. +91 98765 43210"
                    value={myPhone}
                    onChange={(e) => setMyPhone(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant="green"
                  size="default"
                  disabled={savingPhone}
                >
                  <Save className="h-4 w-4" />
                  {phoneSaved
                    ? "Saved!"
                    : savingPhone
                    ? "Saving..."
                    : "Save Number"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onSignOut}
              className="w-full border-[#ff0054]/35 text-[#ff0054] hover:bg-[#ff0054]/5 sm:w-auto"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
