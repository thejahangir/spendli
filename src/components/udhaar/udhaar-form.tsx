"use client";

import { useState, type FormEvent } from "react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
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
import { SelectMenu } from "@/components/ui/select-menu";
import { Switch } from "@/components/ui/switch";
import { createRecordId, formatExactAmount } from "@/lib/add-spend-helpers";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { readPhone } from "@/lib/phone-number";
import { findBudgetForSpend, toSpendCategory } from "@/lib/spend-categories";
import { balanceOf, saveUdhaar } from "@/lib/udhaar";
import { getTodayIso } from "@/lib/utils";
import type {
  BudgetJar,
  Household,
  Profile,
  UdhaarKind,
  UdhaarPerson,
  UdhaarPlace,
} from "@/types/database";

interface UdhaarFormProps {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  people: UdhaarPerson[];
  /** Null for somebody new */
  person: UdhaarPerson | null;
  startWith: UdhaarKind;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Writes down one thing that happened. Mount it to open it. */
export function UdhaarForm({
  profile,
  household,
  jars,
  people,
  person: opened,
  startWith,
  onClose,
  onRefresh,
}: UdhaarFormProps) {
  const [ids] = useState(() => ({
    id: createRecordId(),
    personId: createRecordId(),
  }));
  const [kind, setKind] = useState<UdhaarKind>(startWith);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [place, setPlace] = useState<UdhaarPlace>("cash");
  const [day, setDay] = useState(getTodayIso);
  const [note, setNote] = useState("");
  const [typedDue, setTypedDue] = useState<string | null>(null);
  const [asSpend, setAsSpend] = useState(true);
  const [jarId, setJarId] = useState(() =>
    findBudgetForSpend("Groceries", "", jars)
  );
  const { saving, error, setError, save } = useSaving();

  // Typing a name that is there already adds to the same one
  const person =
    opened ?? people.find((p) => name && sameName(p.name, name)) ?? null;
  const isShop = person ? person.kind === "shop" : kind === "credit";
  const kinds: Array<[UdhaarKind, string]> = !opened
    ? [
        ["gave", "I gave money"],
        ["got", "I got money"],
        ["credit", "Took things, pay later"],
      ]
    : isShop
      ? [
          ["credit", "Took things"],
          ["gave", "I paid"],
          ["got", "They gave back"],
        ]
      : [
          ["gave", "I gave"],
          ["got", "I got"],
        ];

  const numeric = Number(amount) || 0;
  const before = person ? balanceOf(person) : 0;
  const after = before + (kind === "gave" ? numeric : -numeric);
  // All that is left, when this could settle it
  const all =
    (kind === "gave" && before < 0) || (kind === "got" && before > 0)
      ? Math.abs(before)
      : 0;
  const due = typedDue ?? person?.due_on ?? "";
  const moves = kind !== "credit";
  const canBeSpend = isShop && kind === "gave" && place !== "none";
  const suggestions = opened
    ? []
    : people
        .filter(
          (p) =>
            !person && p.name.toLowerCase().includes(name.trim().toLowerCase())
        )
        .slice(0, 4);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const today = getTodayIso();
    const number = phone.trim() ? readPhone(phone) : null;
    if (!person && !name.trim()) {
      setError("Please enter a name.");
      return;
    }
    if (numeric <= 0) {
      setError("Please enter an amount.");
      return;
    }
    if (!person && phone.trim() && !number) {
      setError("Please check the phone number, or leave it empty.");
      return;
    }
    if (!day || day > today) {
      setError("Please pick today or an earlier day.");
      return;
    }
    const isSpend = canBeSpend && asSpend;
    const category = toSpendCategory(
      jars.find((j) => j.id === jarId)?.name ?? "Groceries"
    );
    const done = await save(() =>
      saveUdhaar({
        id: ids.id,
        personId: person?.id ?? ids.personId,
        name: person ? null : name.trim(),
        phone: number,
        personKind: isShop ? "shop" : "person",
        kind,
        amount: numeric,
        place: moves ? place : "none",
        day,
        note: note.trim(),
        dueOn: due || null,
        asSpend: isSpend,
        category,
        jarId,
      })
    );
    if (!done) return;
    if (isSpend) {
      pushFamilyAlert({
        householdId: household.id,
        ...expensePhoneAlert(
          profile.full_name,
          numeric,
          category,
          person?.name ?? name.trim()
        ),
      });
    }
    onClose();
    await onRefresh();
  }

  const who = person?.name ?? (name.trim() || "They");
  const result =
    after === 0
      ? "Then all is settled."
      : after > 0
        ? `Then ${who} has to give you ${formatExactAmount(after)}.`
        : `Then you have to give ${person?.name ?? (name.trim() || "them")} ${formatExactAmount(-after)}.`;

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle className="break-words">
            {opened ? opened.name : "Add udhaar"}
          </DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div role="group" aria-label="What happened?" className="flex flex-wrap gap-2">
            {kinds.map(([value, label]) => (
              <Pill
                key={value}
                active={kind === value}
                onClick={() => {
                  setKind(value);
                  setError(null);
                }}
              >
                {label}
              </Pill>
            ))}
          </div>

          {!opened && (
            <div className="space-y-2">
              <Label htmlFor="udhaar-name">
                {kind === "credit" ? "Name of the shop" : "Name"}
              </Label>
              <Input
                id="udhaar-name"
                autoComplete="off"
                maxLength={60}
                placeholder={
                  kind === "credit" ? "e.g. Sharma Stores" : "e.g. Ramesh"
                }
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
              />
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((p) => (
                    <Pill
                      key={p.id}
                      active={false}
                      onClick={() => setName(p.name)}
                    >
                      {p.name}
                    </Pill>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="udhaar-amount">How much?</Label>
            <AmountInput
              id="udhaar-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError(null);
              }}
            />
            {all > 0 && (
              <div data-amounts="show">
                <Pill
                  active={numeric === all}
                  onClick={() => setAmount(String(all))}
                >
                  All of it ({formatExactAmount(all)})
                </Pill>
              </div>
            )}
            {numeric > 0 && (
              <p className="break-words text-xs text-[#000000]/75">{result}</p>
            )}
          </div>

          {moves && (
            <div className="space-y-2">
              <Label>{kind === "gave" ? "Paid from" : "Put it into"}</Label>
              <div role="group" aria-label="Cash or bank" className="flex flex-wrap gap-2">
                <Pill active={place === "cash"} onClick={() => setPlace("cash")}>
                  Cash in hand
                </Pill>
                <Pill active={place === "bank"} onClick={() => setPlace("bank")}>
                  Bank or UPI
                </Pill>
                <Pill active={place === "none"} onClick={() => setPlace("none")}>
                  Do not change
                </Pill>
              </div>
              {place === "none" && (
                <p className="text-xs text-[#000000]/75">
                  Your cash and bank balance stays the same. Good for old
                  udhaar.
                </p>
              )}
            </div>
          )}

          {canBeSpend && (
            <div className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#000000]">
                    Add it as a spend
                  </p>
                  <p className="text-xs text-[#000000]/75">
                    Turn it off if you added these things in Add Spend before.
                  </p>
                </div>
                <Switch
                  aria-label="Add it as a spend"
                  checked={asSpend}
                  onCheckedChange={setAsSpend}
                />
              </div>
              {asSpend && jars.length > 0 && (
                <SelectMenu
                  ariaLabel="Goes into budget"
                  value={jarId}
                  options={[
                    ...jars.map((j) => ({ value: j.id, label: j.name })),
                    { value: "", label: "No budget" },
                  ]}
                  onChange={setJarId}
                />
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="udhaar-day">When?</Label>
              <Input
                id="udhaar-day"
                type="date"
                max={getTodayIso()}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
            {after !== 0 && (
              <div className="space-y-2">
                <Label htmlFor="udhaar-due">Settle by (optional)</Label>
                <Input
                  id="udhaar-due"
                  type="date"
                  value={due}
                  onChange={(e) => setTypedDue(e.target.value)}
                />
              </div>
            )}
          </div>

          {!person && (
            <div className="space-y-2">
              <Label htmlFor="udhaar-phone">WhatsApp number (optional)</Label>
              <PhoneInput
                id="udhaar-phone"
                autoComplete="off"
                value={phone}
                onChange={setPhone}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="udhaar-note">Note (optional)</Label>
            <Input
              id="udhaar-note"
              maxLength={120}
              placeholder={
                kind === "credit" ? "e.g. Rice and oil" : "e.g. For school fees"
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving
              ? "Saving..."
              : numeric > 0
                ? `Save ${formatExactAmount(numeric)}`
                : "Save"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
