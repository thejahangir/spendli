"use client";

import { useState, type FormEvent } from "react";
import { MessageCircle, Phone, UserMinus } from "lucide-react";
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
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Switch } from "@/components/ui/switch";
import { removeMember, setFamilyHead, setNickname } from "@/lib/family-actions";
import { withFamilyName } from "@/lib/family";
import { buildWhatsAppUrl, formatCurrency, formatShortDate } from "@/lib/utils";
import type { Expense, Household, Profile } from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

const linkClass =
  "inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-sm font-medium text-[#000000] hover:bg-[#F8F9FA]";

interface PersonDialogProps {
  person: Profile;
  colorIndex: number;
  isMe: boolean;
  /** May choose heads and remove people */
  canManage: boolean;
  /** Names and heads work */
  isSetUp: boolean;
  household: Household;
  /** Shared spends of this month, newest first */
  spends: Expense[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function PersonDialog({
  person,
  colorIndex,
  isMe,
  canManage,
  isSetUp,
  household,
  spends,
  onClose,
  onRefresh,
}: PersonDialogProps) {
  const shown = withFamilyName(person);
  const name = shown.full_name || "Family Member";
  const [nickname, setNick] = useState(person.nickname ?? "");
  const [removing, setRemoving] = useState(false);
  const { saving, error, save } = useSaving(
    "Could not save. Check your internet and try again."
  );
  const total = spends.reduce((t, e) => t + Number(e.amount || 0), 0);
  const startedHome = household.created_by === person.id;
  const nickChanged = nickname.trim() !== (person.nickname ?? "");

  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (await save(() => setNickname(person.id, nickname))) await onRefresh();
  }

  async function changeHead(head: boolean) {
    if (await save(() => setFamilyHead(person.id, head))) await onRefresh();
  }

  async function remove() {
    if (!(await save(() => removeMember(person.id)))) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        // No keyboard over the window until a box is tapped
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <div className="flex items-center gap-4">
            <MemberAvatar
              member={shown}
              colorIndex={colorIndex}
              className="[&>*]:h-16 [&>*]:w-16 [&>*]:text-2xl"
            />
            <div className="min-w-0">
              <DialogTitle className="break-words">
                {name}
                {isMe ? " (You)" : ""}
              </DialogTitle>
              <p className="text-sm text-[#000000]/75">
                {[
                  person.nickname ? person.full_name : null,
                  person.is_head ? "Family head" : null,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
              {person.joined_at && (
                <p className="text-sm text-[#000000]/75">
                  Joined in{" "}
                  {new Date(person.joined_at).toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="mt-4 space-y-5">
          {!isMe &&
            (person.phone_number ? (
              <div className="space-y-2">
                <div className="flex gap-3">
                  <a
                    href={`tel:${person.phone_number.replace(/[^\d+]/g, "")}`}
                    className={linkClass}
                  >
                    <Phone className="h-4 w-4 text-[#390099]" />
                    Call
                  </a>
                  <a
                    href={buildWhatsAppUrl("", person.phone_number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    <MessageCircle className="h-4 w-4 text-[#390099]" />
                    WhatsApp
                  </a>
                </div>
                <p className="text-center text-xs tabular-nums text-[#000000]/75">
                  {person.phone_number}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#000000]/75">
                No phone number yet. {name} can add it in My Profile.
              </p>
            ))}

          <section aria-label="Spends this month">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <h3 className="font-medium text-[#000000]">
                Shared spends this month
              </h3>
              <span className="font-medium tabular-nums text-[#000000]">
                {formatCurrency(total)}
              </span>
            </div>
            {spends.length > 0 ? (
              <ul className="mt-1 divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
                {spends.slice(0, 5).map((e) => (
                  <li
                    key={e.id}
                    className="flex justify-between gap-3 py-2.5 text-sm text-[#000000]"
                  >
                    <span className="min-w-0 truncate">
                      {e.note || e.category}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <span className="text-xs text-[#000000]/75">
                        {formatShortDate(e.expense_date)}
                      </span>{" "}
                      {formatCurrency(Number(e.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-[#000000]/75">None so far.</p>
            )}
            {spends.length > 5 && (
              <p className="text-xs text-[#000000]/75">
                And {spends.length - 5} more. See them all in Month Wise Summary.
              </p>
            )}
          </section>

          {isSetUp && (
            <form onSubmit={saveName} className="space-y-1.5">
              <Label htmlFor="nickname">Name in the family</Label>
              <div className="flex gap-2">
                <Input
                  id="nickname"
                  autoComplete="off"
                  maxLength={40}
                  placeholder="e.g. Mummy, Papa, Dadi"
                  value={nickname}
                  onChange={(e) => setNick(e.target.value)}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="submit"
                  disabled={saving || !nickChanged}
                  className="px-4"
                >
                  Save
                </Button>
              </div>
              <p className="text-xs text-[#000000]/75">
                Everyone in the family sees this name. Leave it empty to show{" "}
                {person.full_name}.
              </p>
            </form>
          )}

          {isSetUp && canManage && (!isMe || person.is_head) && (
            <label
              htmlFor="family-head"
              className="flex min-h-[48px] items-center justify-between gap-4"
            >
              <span className="text-sm text-[#000000]">
                <span className="block font-medium">Family head</span>
                <span className="block text-xs text-[#000000]/75">
                  {startedHome && !isMe
                    ? "Started this family, so always a family head"
                    : "Can let people join, remove people and change the code"}
                </span>
              </span>
              <Switch
                id="family-head"
                checked={Boolean(person.is_head)}
                disabled={saving || (startedHome && !isMe)}
                onCheckedChange={changeHead}
              />
            </label>
          )}

          {canManage && !isMe && !person.is_head && (
            <div>
              <Collapse open={removing}>
                <div className="space-y-3 rounded-xl border border-[#ff0054]/40 p-3">
                  <p className="text-sm text-[#000000]">
                    {name} will not see your family&apos;s spends any more. What{" "}
                    {name} added stays.
                    {isSetUp &&
                      " Your family gets a new code, so the old one cannot be used to come back."}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => setRemoving(false)}
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={saving}
                      onClick={remove}
                    >
                      {saving ? "Removing..." : "Remove"}
                    </Button>
                  </div>
                </div>
              </Collapse>
              <Collapse open={!removing}>
                <button
                  type="button"
                  onClick={() => setRemoving(true)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
                >
                  <UserMinus className="h-4 w-4" />
                  Remove from the family
                </button>
              </Collapse>
            </div>
          )}
          <ErrorNote text={error} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
