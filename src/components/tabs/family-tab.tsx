"use client";

import { useState } from "react";
import { ChevronRight, Lock, LogOut, Phone, UserPlus } from "lucide-react";
import { AskSettings } from "@/components/big-spends/ask-settings";
import {
  LeaveDialog,
  RemindDialog,
  RequestsCard,
} from "@/components/family/family-dialogs";
import { HomeSettings } from "@/components/family/home-settings";
import { InviteDialog } from "@/components/family/invite-dialog";
import { PersonDialog } from "@/components/family/person-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import { MemberAvatar } from "@/components/ui/member-avatar";
import {
  daysSinceAdded,
  describeAdded,
  hasFamilyHeads,
  needsReminder,
  withFamilyName,
} from "@/lib/family";
import { LEFT_FAMILY, sumOf } from "@/lib/past-months";
import { formatCurrency } from "@/lib/utils";
import type {
  BudgetJar,
  Expense,
  Household,
  JoinRequest,
  Profile,
} from "@/types/database";

interface FamilyTabProps {
  /** With their real names, as family names are chosen here */
  profile: Profile;
  members: Profile[];
  household: Household;
  jars: BudgetJar[];
  requests: JoinRequest[];
  monthExpenses: Expense[];
  /** The last two months */
  recentExpenses: Expense[];
  monthLabel: string;
  /** Changes whenever something was saved */
  version: unknown;
  onOpenProfile: () => void;
  onRefresh: () => Promise<void>;
  onLeft: () => Promise<void>;
}

export function FamilyTab({
  profile,
  members,
  household,
  jars,
  requests,
  monthExpenses,
  recentExpenses,
  monthLabel,
  version,
  onOpenProfile,
  onRefresh,
  onLeft,
}: FamilyTabProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [remindId, setRemindId] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const isSetUp = hasFamilyHeads(members);
  const me = members.find((m) => m.id === profile.id) ?? profile;
  // Until heads exist, everyone may remove people, as before
  const canManage = isSetUp ? Boolean(me.is_head) : true;

  const shared = monthExpenses.filter((e) => !e.is_private);
  const myPrivate = sumOf(
    monthExpenses.filter((e) => e.is_private && e.user_id === profile.id)
  );
  const ids = new Set(members.map((m) => m.id));
  const fromOthers = sumOf(shared.filter((e) => !ids.has(e.user_id)));

  const openIndex = members.findIndex((m) => m.id === openId);
  const openPerson = members[openIndex];
  const remindPerson = members.find((m) => m.id === remindId);

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Family"
        detail={`Everyone in ${household.name}`}
      >
        <Button
          type="button"
          onClick={() => setInviting(true)}
          className="shrink-0 px-4"
        >
          <UserPlus className="h-4 w-4" />
          Invite
        </Button>
      </PageTitle>

      <RequestsCard
        requests={requests}
        canAnswer={canManage}
        onRefresh={onRefresh}
      />

      {!me.phone_number && (
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-[#390099]/30 bg-[#390099]/5 px-4 text-left text-sm text-[#000000] dark:border-[#b79cff]/40 dark:bg-[#b79cff]/10"
        >
          <Phone className="h-4 w-4 shrink-0 text-[#390099]" />
          <span className="min-w-0 flex-1 py-2">
            Add your phone number, so your family can call you from here
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
        </button>
      )}

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2 sm:pb-2">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Family members ({members.length})</CardTitle>
              <p className="pr-6 text-sm font-medium tabular-nums text-[#000000]">
                {formatCurrency(sumOf(shared))}
              </p>
            </div>
            <p className="text-xs text-[#000000]/75">
              Shared spends in {monthLabel}
            </p>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
              {members.map((member, index) => {
                const isMe = member.id === profile.id;
                const shown = withFamilyName(member);
                const name = shown.full_name || "Family Member";
                const days = daysSinceAdded(member.id, recentExpenses);
                return (
                  <li key={member.id} className="py-1">
                    <button
                      type="button"
                      onClick={() => setOpenId(member.id)}
                      className="-mx-2 flex min-h-[60px] w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
                    >
                      <MemberAvatar
                        member={shown}
                        colorIndex={index}
                        className="[&>*]:h-11 [&>*]:w-11 [&>*]:text-base"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 truncate text-sm font-medium text-[#000000]">
                            {name}
                            {isMe ? " (You)" : ""}
                          </span>
                          {member.is_head && (
                            <span className="shrink-0 rounded-full bg-[#390099]/10 px-2 py-0.5 text-[11px] font-medium text-[#390099]">
                              Head
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-[#000000]/75">
                          {describeAdded(days)}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                        {formatCurrency(
                          sumOf(shared.filter((e) => e.user_id === member.id))
                        )}
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="-ml-1 h-4 w-4 shrink-0 text-[#000000]/45"
                      />
                    </button>
                    {!isMe && needsReminder(days) && (
                      <button
                        type="button"
                        aria-label={`Remind ${name}`}
                        onClick={() => setRemindId(member.id)}
                        className="-mt-2 ml-14 inline-flex min-h-[44px] items-center text-xs font-medium text-[#390099]"
                      >
                        Remind on WhatsApp
                      </button>
                    )}
                  </li>
                );
              })}
              {fromOthers > 0 && (
                <li className="flex min-h-[48px] items-center justify-between gap-3 pr-6 text-sm text-[#000000]">
                  <span>{LEFT_FAMILY}</span>
                  <span className="font-medium tabular-nums">
                    {formatCurrency(fromOthers)}
                  </span>
                </li>
              )}
            </ul>
            {myPrivate > 0 && (
              <p className="mt-2 flex items-start gap-2 text-xs text-[#000000]/75">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                You also have {formatCurrency(myPrivate)} of private spends.
                Only you see this.
              </p>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4 sm:space-y-6 lg:col-span-5">
          <HomeSettings
            household={household}
            jars={jars}
            version={version}
            onRefresh={onRefresh}
          />
          {members.length > 1 && (
            <AskSettings household={household} onRefresh={onRefresh} />
          )}
          {isSetUp && (
            <button
              type="button"
              onClick={() => setLeaving(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
            >
              <LogOut className="h-4 w-4" />
              Leave this family
            </button>
          )}
        </div>
      </div>

      {inviting && (
        <InviteDialog
          household={household}
          canReplace={isSetUp && canManage}
          asksFirst={isSetUp}
          onClose={() => setInviting(false)}
          onRefresh={onRefresh}
        />
      )}
      {openPerson && (
        <PersonDialog
          key={openPerson.id}
          person={openPerson}
          colorIndex={openIndex}
          isMe={openPerson.id === profile.id}
          canManage={canManage}
          isSetUp={isSetUp}
          household={household}
          spends={shared.filter((e) => e.user_id === openPerson.id)}
          onClose={() => setOpenId(null)}
          onRefresh={onRefresh}
        />
      )}
      {remindPerson && (
        <RemindDialog person={remindPerson} onClose={() => setRemindId(null)} />
      )}
      {leaving && (
        <LeaveDialog
          me={me}
          household={household}
          members={members}
          onClose={() => setLeaving(false)}
          onLeft={onLeft}
        />
      )}
    </div>
  );
}
