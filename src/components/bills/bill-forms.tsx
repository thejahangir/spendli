"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectMenu } from "@/components/ui/select-menu";
import { Switch } from "@/components/ui/switch";
import { createRecordId } from "@/lib/add-spend-helpers";
import { addBills, changeBill } from "@/lib/bill-actions";
import {
  billBudget,
  billCategory,
  billKey,
  EVERY_OPTIONS,
  isSubscriptionName,
  REMIND_OPTIONS,
  sameHelper,
  USUAL_BILLS,
  type BillView,
  type FoundBill,
} from "@/lib/bills";
import type { HelperView } from "@/lib/helper-pay";
import { formatCurrency } from "@/lib/utils";
import type { BudgetJar } from "@/types/database";

/** No keyboard over the window until a box is tapped */
export const focusWindow = (e: Event) => {
  e.preventDefault();
  (e.currentTarget as HTMLElement).focus();
};

interface Draft {
  id: string;
  /** Picked from the ready names, so the name needs no box */
  ready: boolean;
  name: string;
  amount: string;
  dueDate: string;
  every: number;
  subscription: boolean;
}

const newDraft = (from?: Partial<Draft>): Draft => ({
  id: createRecordId(),
  ready: false,
  name: "",
  amount: "",
  dueDate: "",
  every: 1,
  subscription: false,
  ...from,
});

const fromFound = (f: FoundBill) =>
  newDraft({
    ready: true,
    name: f.name,
    amount: f.amount ? String(f.amount) : "",
    dueDate: f.dueDate,
    every: f.every,
    subscription: f.subscription,
  });

const fromUsual = (name: string) => {
  const known = USUAL_BILLS.find((b) => b.name === name);
  return newDraft({
    ready: true,
    name,
    every: known?.every ?? 1,
    subscription: known?.subscription ?? false,
  });
};

interface AddBillsDialogProps {
  householdId: string;
  jars: BudgetJar[];
  bills: BillView[];
  helpers: HelperView[];
  /** Seen in the family's own shared spends */
  found: FoundBill[];
  /** Picked already when opened from the first-time guide. "" = type a name. */
  startWith?: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

/** Adds one or many bills in one go. */
export function AddBillsDialog({
  householdId,
  jars,
  bills,
  helpers,
  found,
  startWith,
  onClose,
  onRefresh,
}: AddBillsDialogProps) {
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    if (startWith === undefined) return [];
    const seen = found.find((f) => f.name === startWith);
    return [
      seen ? fromFound(seen) : startWith ? fromUsual(startWith) : newDraft(),
    ];
  });
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again. What you typed is still here."
  );

  const taken = new Set(
    [
      ...bills.map((b) => b.bill.name),
      ...helpers.map((h) => h.vendor.name),
      ...found.map((f) => f.name),
    ].map(billKey)
  );
  const usualNames = USUAL_BILLS.map((b) => b.name).filter(
    (name) => !taken.has(billKey(name))
  );

  const change = (id: string, changes: Partial<Draft>) => {
    setError(null);
    setDrafts((now) =>
      now.map((d) => (d.id === id ? { ...d, ...changes } : d))
    );
  };
  const isPicked = (name: string) =>
    drafts.some((d) => d.ready && d.name === name);
  const toggle = (name: string, make: () => Draft) => {
    setError(null);
    setDrafts((now) =>
      now.some((d) => d.ready && d.name === name)
        ? now.filter((d) => !(d.ready && d.name === name))
        : [...now, make()]
    );
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (drafts.some((d) => !d.name.trim())) {
      setError("Please enter the name of the bill.");
      return;
    }
    const dateless = drafts.find((d) => !d.dueDate);
    if (dateless) {
      setError(`When is ${dateless.name.trim()} due? Please pick a date.`);
      return;
    }
    const ok = await save(() =>
      addBills(
        drafts.map((d) => {
          const name = d.name.trim();
          return {
            id: d.id,
            household_id: householdId,
            name,
            amount: Number(d.amount) || 0,
            category: billCategory(name),
            jar_id: billBudget(name, jars) || null,
            every_months: d.every,
            due_day: Number(d.dueDate.slice(8, 10)),
            due_date: d.dueDate,
            remind_days: 3,
            is_subscription: d.subscription || isSubscriptionName(name),
          };
        })
      )
    );
    if (!ok) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle>Add bills</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            Pick as many as you like. They come back by themselves.
          </p>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-5">
          {found.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#000000]">
                Found in your spends
              </p>
              <div className="flex flex-wrap gap-2">
                {found.map((f) => (
                  <Pill
                    key={f.name}
                    active={isPicked(f.name)}
                    onClick={() => toggle(f.name, () => fromFound(f))}
                  >
                    {f.name} • {formatCurrency(f.amount)}
                  </Pill>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm font-medium text-[#000000]">
              {found.length > 0 ? "Other usual bills" : "Usual bills"}
            </p>
            <div className="flex flex-wrap gap-2">
              {usualNames.map((name) => (
                <Pill
                  key={name}
                  active={isPicked(name)}
                  onClick={() => toggle(name, () => fromUsual(name))}
                >
                  {name}
                </Pill>
              ))}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setDrafts((now) => [...now, newDraft()]);
                }}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-dashed border-[#390099] px-4 text-xs font-medium text-[#390099]"
              >
                <Plus className="h-4 w-4" />
                Another bill
              </button>
            </div>
          </div>

          {drafts.map((d) => {
            const helper = sameHelper(d.name, helpers);
            return (
              <div
                key={d.id}
                role="group"
                aria-label={d.name || "New bill"}
                className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  {d.ready ? (
                    <p className="text-base font-medium text-[#000000]">
                      {d.name}
                    </p>
                  ) : (
                    <Label htmlFor={`bill-name-${d.id}`}>
                      What is the bill for?
                    </Label>
                  )}
                  <button
                    type="button"
                    aria-label={`Take out ${d.name || "this bill"}`}
                    onClick={() =>
                      setDrafts((now) => now.filter((x) => x.id !== d.id))
                    }
                    className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center text-[#000000]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {!d.ready && (
                  <Input
                    id={`bill-name-${d.id}`}
                    autoComplete="off"
                    maxLength={60}
                    placeholder="e.g. Car insurance"
                    value={d.name}
                    onChange={(e) => change(d.id, { name: e.target.value })}
                  />
                )}
                {helper && (
                  <p className="text-sm text-[#000000]">
                    {helper.vendor.name} is already in Helpers &amp; Monthly
                    Pay, so you may not need this.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`bill-amount-${d.id}`}>
                      About how much?
                    </Label>
                    <AmountInput
                      id={`bill-amount-${d.id}`}
                      value={d.amount}
                      onChange={(amount) => change(d.id, { amount })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`bill-date-${d.id}`}>Next due on</Label>
                    <Input
                      id={`bill-date-${d.id}`}
                      type="date"
                      value={d.dueDate}
                      onChange={(e) => change(d.id, { dueDate: e.target.value })}
                    />
                  </div>
                </div>
                <SelectMenu
                  ariaLabel={`How often, ${d.name || "new bill"}`}
                  value={d.every}
                  options={EVERY_OPTIONS}
                  onChange={(every) => change(d.id, { every })}
                />
              </div>
            );
          })}

          <ErrorNote text={error} />
          {drafts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-[#000000]/75">
                If the amount is different each time, you can leave it empty.
              </p>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : drafts.length === 1
                    ? "Add Bill"
                    : `Add ${drafts.length} Bills`}
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditBillDialogProps {
  view: BillView;
  jars: BudgetJar[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function EditBillDialog({
  view,
  jars,
  onClose,
  onRefresh,
}: EditBillDialogProps) {
  // As it was when the window opened, so a payment made meanwhile on another
  // phone is noticed instead of being undone
  const [bill] = useState(view.bill);
  const [name, setName] = useState(bill.name);
  const [amount, setAmount] = useState(view.amount ? String(view.amount) : "");
  const [dueDate, setDueDate] = useState(bill.due_date);
  const [every, setEvery] = useState(bill.every_months);
  const [jarId, setJarId] = useState(bill.jar_id ?? "");
  const [remind, setRemind] = useState(bill.remind_days);
  const [subscription, setSubscription] = useState(bill.is_subscription);
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again. What you typed is still here."
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const newName = name.trim();
    if (!newName || !dueDate) {
      setError(
        newName
          ? "Please pick the next due date."
          : "Please enter the name of the bill."
      );
      return;
    }
    const ok = await save(() =>
      changeBill(bill, {
        name: newName,
        amount: Number(amount) || 0,
        category: newName === bill.name ? bill.category : billCategory(newName),
        jar_id: jarId || null,
        every_months: every,
        // A date that was not touched keeps its day, e.g. the 31st
        ...(dueDate !== bill.due_date && {
          due_date: dueDate,
          due_day: Number(dueDate.slice(8, 10)),
        }),
        remind_days: remind,
        is_subscription: subscription,
      })
    );
    if (ok) onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusWindow}>
        <DialogHeader>
          <DialogTitle>Change {bill.name}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bill-name">Name</Label>
            <Input
              id="bill-name"
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bill-amount">About how much?</Label>
              <AmountInput
                id="bill-amount"
                value={amount}
                onChange={setAmount}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bill-date">Next due on</Label>
              <Input
                id="bill-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setError(null);
                }}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>How often?</Label>
            <SelectMenu
              ariaLabel="How often?"
              value={every}
              options={EVERY_OPTIONS}
              onChange={setEvery}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Remind me</Label>
            <SelectMenu
              ariaLabel="Remind me"
              value={remind}
              options={REMIND_OPTIONS}
              onChange={setRemind}
            />
            <p className="text-xs text-[#000000]/75">
              Your whole family sees the reminder on the Home page.
            </p>
          </div>
          {jars.length > 0 && (
            <div className="space-y-1.5">
              <Label>Goes into budget</Label>
              <SelectMenu
                ariaLabel="Goes into budget"
                value={jarId}
                options={[
                  ...jars.map((j) => ({ value: j.id, label: j.name })),
                  { value: "", label: "No budget" },
                ]}
                onChange={setJarId}
              />
            </div>
          )}
          <label
            htmlFor="bill-subscription"
            className="flex min-h-[48px] items-center justify-between gap-4 text-sm text-[#000000]"
          >
            <span>
              <span className="block font-medium">Subscription</span>
              <span className="block text-xs text-[#000000]/75">
                An app or membership you could stop
              </span>
            </span>
            <Switch
              id="bill-subscription"
              checked={subscription}
              onCheckedChange={setSubscription}
            />
          </label>
          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
