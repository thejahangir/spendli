"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { focusWindow } from "@/components/bills/bill-forms";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { formatExactAmount } from "@/lib/add-spend-helpers";
import { FriendlyError } from "@/lib/budget-actions";
import { phoneForBox, readPhone } from "@/lib/phone-number";
import {
  balanceOf,
  changeUdhaarPerson,
  deleteUdhaarEntry,
  dueLine,
  ENTRIES_SHOWN,
  entryLabel,
  isUdhaarLate,
  loadUdhaarEntries,
  reminderText,
} from "@/lib/udhaar";
import { buildWhatsAppUrl, formatShortDate } from "@/lib/utils";
import type {
  Profile,
  UdhaarEntry,
  UdhaarKind,
  UdhaarPerson,
} from "@/types/database";

interface UdhaarDetailsProps {
  person: UdhaarPerson;
  members: Profile[];
  meId: string;
  onAdd: (kind: UdhaarKind) => void;
  onDelete: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function UdhaarDetails(props: UdhaarDetailsProps) {
  const { person, onClose } = props;
  const [view, setView] = useState<"show" | "edit" | "delete">("show");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle className="break-words">
            {view === "delete"
              ? `Delete ${person.name}?`
              : view === "edit"
                ? `Change ${person.name}`
                : person.name}
          </DialogTitle>
        </DialogHeader>
        {view === "edit" ? (
          <EditPerson {...props} onDone={() => setView("show")} />
        ) : view === "delete" ? (
          <div className="mt-3 space-y-4 text-sm text-[#000000]">
            <p>
              The whole list with {person.name} goes away for your family.{" "}
              {balanceOf(person) !== 0 &&
                `${formatExactAmount(Math.abs(balanceOf(person)))} is not settled yet. `}
              Your spends, cash and bank balance stay as they are.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setView("show")}
              >
                Keep
              </Button>
              <Button type="button" variant="danger" onClick={props.onDelete}>
                Delete
              </Button>
            </div>
          </div>
        ) : (
          <Show {...props} onView={setView} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Show({
  person,
  members,
  meId,
  onAdd,
  onRefresh,
  onView,
}: UdhaarDetailsProps & { onView: (view: "edit" | "delete") => void }) {
  const [entries, setEntries] = useState<UdhaarEntry[] | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const { saving, error, save } = useSaving();
  const balance = balanceOf(person);
  const isShop = person.kind === "shop";

  // Loaded again when somebody adds or removes something
  useEffect(() => {
    let isOpen = true;
    loadUdhaarEntries(person.id).then(
      (loaded) => {
        if (!isOpen) return;
        setEntries(loaded);
        setIsFailed(false);
      },
      () => isOpen && setIsFailed(true)
    );
    return () => {
      isOpen = false;
    };
  }, [person.id, person.changed_at]);

  const nameOf = (id: string | null) =>
    id === meId
      ? "You"
      : (members.find((m) => m.id === id)?.full_name ?? "Someone who left");

  async function remove(entry: UdhaarEntry) {
    if (await save(() => deleteUdhaarEntry(entry.id))) {
      setRemoving(null);
      setEntries((now) => now?.filter((e) => e.id !== entry.id) ?? null);
      await onRefresh();
    }
  }

  return (
    <div className="mt-2 space-y-4">
      <div>
        <p className="text-sm text-[#000000]">
          {balance === 0
            ? "Nothing left"
            : balance > 0
              ? "They have to give you"
              : "You have to give"}
        </p>
        <p
          className={`text-3xl font-medium tabular-nums ${
            balance > 0
              ? "text-[#008000]"
              : balance < 0
                ? "text-[#9e0059]"
                : "text-[#000000]"
          }`}
        >
          {formatExactAmount(Math.abs(balance))}
        </p>
        <p
          className={`text-xs ${
            isUdhaarLate(person)
              ? "font-medium text-[#ff0054]"
              : "text-[#000000]/75"
          }`}
        >
          {dueLine(person)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant={isShop || balance > 0 ? "outline" : "default"}
          onClick={() => onAdd(isShop ? "credit" : "gave")}
        >
          {isShop ? "Took things" : "I gave"}
        </Button>
        <Button
          type="button"
          variant={isShop || balance > 0 ? "default" : "outline"}
          onClick={() => onAdd(isShop ? "gave" : "got")}
        >
          {isShop ? "I paid" : "I got"}
        </Button>
      </div>
      {balance > 0 && (
        <Button asChild variant="outline" className="w-full">
          <a
            href={buildWhatsAppUrl(reminderText(person), person.phone)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="h-4 w-4" />
            Remind on WhatsApp
          </a>
        </Button>
      )}

      <section aria-label="What happened" className="space-y-1">
        <h3 className="text-sm font-medium text-[#000000]">What happened</h3>
        {isFailed && (
          <ErrorNote text="Could not load this list. Check your internet and open it again." />
        )}
        {!entries && !isFailed && (
          <p role="status" className="py-2 text-sm text-[#000000]/75">
            Opening...
          </p>
        )}
        <ul className="divide-y divide-dashed divide-[#919EAB]/25">
          {(entries ?? []).map((entry) => (
            <li key={entry.id} className="py-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 text-sm text-[#000000]">
                  <p className="font-medium">
                    {entryLabel(entry.kind, person.kind)}{" "}
                    <span className="tabular-nums">
                      {formatExactAmount(Number(entry.amount))}
                    </span>
                  </p>
                  <p className="break-words text-xs text-[#000000]/75">
                    {[
                      formatShortDate(entry.happened_on),
                      entry.place === "cash"
                        ? "Cash"
                        : entry.place === "bank"
                          ? "Bank / UPI"
                          : "",
                      entry.expense_id ? "Added as a spend" : "",
                      `By ${nameOf(entry.added_by)}`,
                      entry.note ?? "",
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${entryLabel(entry.kind, person.kind)} ${formatExactAmount(Number(entry.amount))}`}
                  aria-expanded={removing === entry.id}
                  onClick={() =>
                    setRemoving((now) => (now === entry.id ? null : entry.id))
                  }
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/65 hover:bg-[#F8F9FA]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {removing === entry.id && (
                <div className="mt-1 space-y-2 rounded-xl bg-[#F8F9FA] p-3 text-sm text-[#000000]">
                  <p>
                    Remove this?{" "}
                    {entry.expense_id
                      ? "The spend goes too, and the money returns to your balance."
                      : entry.place !== "none"
                        ? "Your cash or bank balance is corrected too."
                        : ""}
                  </p>
                  <ErrorNote text={error} />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRemoving(null)}
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={saving}
                      onClick={() => remove(entry)}
                    >
                      {saving ? "Removing..." : "Remove"}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {entries?.length === ENTRIES_SHOWN && (
          <p className="text-xs text-[#000000]/75">
            Only the last {ENTRIES_SHOWN} are shown. The total counts all.
          </p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="ghost" onClick={() => onView("edit")}>
          <Pencil className="h-4 w-4" />
          Change
        </Button>
        <Button type="button" variant="ghost" onClick={() => onView("delete")}>
          <Trash2 className="h-4 w-4" />
          Delete
        </Button>
      </div>
    </div>
  );
}

function EditPerson({
  person,
  onRefresh,
  onDone,
}: UdhaarDetailsProps & { onDone: () => void }) {
  const [name, setName] = useState(person.name);
  const [phone, setPhone] = useState(() => phoneForBox(person.phone));
  const [due, setDue] = useState(person.due_on ?? "");
  const { saving, error, save } = useSaving();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const done = await save(async () => {
      if (!name.trim()) throw new FriendlyError("Please enter a name.");
      const number = phone.trim() ? readPhone(phone) : null;
      if (phone.trim() && !number) {
        throw new FriendlyError(
          "Please check the phone number, or leave it empty."
        );
      }
      await changeUdhaarPerson(person.id, {
        name: name.trim(),
        phone: number,
        due_on: due || null,
      });
    });
    if (!done) return;
    await onRefresh();
    onDone();
  }

  return (
    <form noValidate onSubmit={submit} className="mt-3 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="udhaar-edit-name">Name</Label>
        <Input
          id="udhaar-edit-name"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="udhaar-edit-phone">WhatsApp number (optional)</Label>
        <PhoneInput
          id="udhaar-edit-phone"
          autoComplete="off"
          value={phone}
          onChange={setPhone}
        />
      </div>
      {balanceOf(person) !== 0 && (
        <div className="space-y-2">
          <Label htmlFor="udhaar-edit-due">Settle by (optional)</Label>
          <Input
            id="udhaar-edit-due"
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </div>
      )}
      <ErrorNote text={error} />
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" onClick={onDone}>
          Back
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
    </form>
  );
}
