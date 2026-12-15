"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { nextHead, reminderText, withFamilyName } from "@/lib/family";
import { answerRequest, leaveFamily } from "@/lib/family-actions";
import { buildWhatsAppUrl } from "@/lib/utils";
import type { Household, JoinRequest, Profile } from "@/types/database";

interface RequestsCardProps {
  requests: JoinRequest[];
  /** Family heads can answer. Others only see who waits. */
  canAnswer: boolean;
  onRefresh: () => Promise<void>;
}

export function RequestsCard({
  requests,
  canAnswer,
  onRefresh,
}: RequestsCardProps) {
  const { saving, error, save } = useSaving(
    "Could not save your answer. Check your internet and try again."
  );
  // A problem stays on screen after the request is gone
  if (!requests.length) return <ErrorNote text={error} />;

  async function answer(request: JoinRequest, allow: boolean) {
    await save(() => answerRequest(request.user_id, allow));
    await onRefresh();
  }

  return (
    <Card className="border-[#390099]/40 dark:border-[#b79cff]/40">
      <CardHeader className="pb-2 sm:pb-2">
        <CardTitle>Wants to join your family</CardTitle>
        <p className="text-xs text-[#000000]/75">
          {canAnswer
            ? "Only say yes to people you know. They will see all shared spends."
            : "A family head can let them in."}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
          {requests.map((request) => (
            <li
              key={request.user_id}
              className="flex flex-wrap items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0 break-words text-base font-medium text-[#000000]">
                {request.full_name}
              </span>
              {canAnswer && (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    aria-label={`Do not allow ${request.full_name}`}
                    onClick={() => answer(request, false)}
                    className="text-sm sm:text-sm"
                  >
                    No
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    aria-label={`Allow ${request.full_name}`}
                    onClick={() => answer(request, true)}
                    className="text-sm sm:text-sm"
                  >
                    Allow
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
        <ErrorNote text={error} />
      </CardContent>
    </Card>
  );
}

export function RemindDialog({
  person,
  onClose,
}: {
  person: Profile;
  onClose: () => void;
}) {
  const name = withFamilyName(person).full_name || "there";
  const [text, setText] = useState(() => reminderText(name));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        // No keyboard over the window until a box is tapped
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Remind {name}</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="remind-text">Your message</Label>
            <textarea
              id="remind-text"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] p-3 text-base text-[#000000] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
            />
          </div>
          {!person.phone_number && (
            <p className="text-sm text-[#000000]/75">
              {name} has no phone number in Spendli, so WhatsApp will ask you
              who to send it to.
            </p>
          )}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={!text.trim()}
            onClick={() => {
              window.open(
                buildWhatsAppUrl(text.trim(), person.phone_number),
                "_blank",
                "noopener,noreferrer"
              );
              onClose();
            }}
          >
            <MessageCircle className="h-5 w-5" />
            Open WhatsApp
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface LeaveDialogProps {
  me: Profile;
  household: Household;
  members: Profile[];
  onClose: () => void;
  onLeft: () => Promise<void>;
}

export function LeaveDialog({
  me,
  household,
  members,
  onClose,
  onLeft,
}: LeaveDialogProps) {
  const { saving, error, save } = useSaving(
    "Could not leave. Check your internet and try again."
  );
  const alone = members.length <= 1;
  const heir = nextHead(members, me.id);

  async function leave() {
    if (await save(leaveFamily)) await onLeft();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Leave {household.name}?</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          <ul className="list-disc space-y-2 pl-5 text-sm text-[#000000]">
            {alone ? (
              <li>
                <span className="font-medium">
                  You are the only one here, so nobody can open this family
                  again.
                </span>{" "}
                You will lose all its spends, budgets and lists.
              </li>
            ) : (
              <>
                <li>The shared spends you added stay with the family.</li>
                <li>
                  Your private spends stay hidden. You will not see them either.
                </li>
                <li>
                  To come back, you need the family code and a yes from a
                  family head.
                </li>
              </>
            )}
            {heir && (
              <li>
                {withFamilyName(heir).full_name} will become family head. To
                choose someone else, tap their name on the Family page first.
              </li>
            )}
            <li>After this you can join or start another family.</li>
          </ul>
          <ErrorNote text={error} />
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Stay
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={saving}
              onClick={leave}
            >
              {saving ? "Leaving..." : "Leave"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
