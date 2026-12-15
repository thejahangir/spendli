"use client";

import { useState, type FormEvent } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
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
import { createRecordId } from "@/lib/add-spend-helpers";
import { saveHelpers } from "@/lib/helper-actions";
import {
  dateInMonth,
  guessKind,
  HELPER_PRESETS,
  KIND_LABELS,
  monthName,
  monthStart,
  ordinal,
  type HelperPreset,
  type HelperView,
} from "@/lib/helper-pay";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import type { HelperKind, Vendor } from "@/types/database";

const PAY_DAYS = Array.from({ length: 31 }, (_, i) => ({
  value: i + 1,
  label: i === 30 ? "Last day of the month" : `${ordinal(i + 1)} of every month`,
}));

const KINDS = (Object.keys(KIND_LABELS) as HelperKind[]).map((value) => ({
  value,
  label: KIND_LABELS[value],
}));

interface Draft {
  id: string;
  /** Preset label, or "" when typed by hand */
  preset: string;
  name: string;
  amount: string;
  payDay: number;
  /** null means "guess from the name" */
  kind: HelperKind | null;
}

interface AddHelpersDialogProps {
  householdId: string;
  vendors: Vendor[];
  /** Picked already when opened from the first-time guide */
  startWith?: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const newDraft = (preset?: HelperPreset): Draft => ({
  id: createRecordId(),
  preset: preset?.label ?? "",
  name: preset?.label ?? "",
  amount: "",
  payDay: preset?.payDay ?? 5,
  kind: preset?.kind ?? null,
});

/** Adds one or many helpers and monthly bills in one go. */
export function AddHelpersDialog({
  householdId,
  vendors,
  startWith,
  onClose,
  onRefresh,
}: AddHelpersDialogProps) {
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const preset = HELPER_PRESETS.find((p) => p.label === startWith);
    return preset ? [newDraft(preset)] : [];
  });
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const { saving, error, setError, save } = useSaving();
  const today = getTodayIso();

  const change = (id: string, part: Partial<Draft>) => {
    setError(null);
    setDrafts((now) => now.map((d) => (d.id === id ? { ...d, ...part } : d)));
  };
  const remove = (id: string) =>
    setDrafts((now) => now.filter((d) => d.id !== id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (drafts.some((d) => !d.name.trim())) {
      setError("Please enter a name for each one.");
      return;
    }
    const startMonth = monthStart(today, alreadyPaid ? 1 : 0);
    const ok = await save(() =>
      saveHelpers(
        drafts.map((d) => ({
          id: d.id,
          household_id: householdId,
          name: d.name.trim(),
          default_amount: Number(d.amount) || 0,
          kind: d.kind ?? guessKind(d.name),
          pay_day: d.payDay,
          due_date: dateInMonth(startMonth, d.payDay),
          start_month: startMonth,
        }))
      )
    );
    if (!ok) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Who do you pay every month?</DialogTitle>
          <p className="text-sm text-[#000000]/75">Pick one or more.</p>
        </DialogHeader>

        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-2">
            {HELPER_PRESETS.map((preset) => {
              const picked = drafts.find((d) => d.preset === preset.label);
              const isAdded = vendors.some((v) =>
                v.name.toLowerCase().includes(preset.label.toLowerCase())
              );
              return (
                <Pill
                  key={preset.label}
                  active={Boolean(picked)}
                  onClick={() =>
                    picked
                      ? remove(picked.id)
                      : setDrafts((now) => [...now, newDraft(preset)])
                  }
                >
                  <span className="inline-flex items-center gap-1.5">
                    {isAdded && <Check aria-label="Added already" className="h-3.5 w-3.5" />}
                    {preset.label}
                  </span>
                </Pill>
              );
            })}
            <Pill
              active={false}
              onClick={() => setDrafts((now) => [...now, newDraft()])}
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Someone else
              </span>
            </Pill>
          </div>

          {drafts.map((d) => {
            const kind = d.kind ?? guessKind(d.name);
            const title = d.name.trim() || "New one";
            return (
              <div
                key={d.id}
                role="group"
                aria-label={title}
                className="space-y-3 rounded-xl border border-[#E6EAF0] bg-[#F8F9FA] p-3"
              >
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Label htmlFor={`name-${d.id}`}>Name</Label>
                    <Input
                      id={`name-${d.id}`}
                      autoComplete="off"
                      maxLength={60}
                      placeholder="e.g. Maid or Gym"
                      value={d.name}
                      onChange={(e) => change(d.id, { name: e.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${title}`}
                    onClick={() => remove(d.id)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000]/75"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`amount-${d.id}`}>Pay for each month</Label>
                  <AmountInput
                    id={`amount-${d.id}`}
                    value={d.amount}
                    onChange={(amount) => change(d.id, { amount })}
                  />
                  <p className="text-xs text-[#000000]/75">
                    Leave it empty if it changes every month.
                  </p>
                </div>
                <SelectMenu
                  ariaLabel={`Pay day for ${title}`}
                  value={d.payDay}
                  options={PAY_DAYS}
                  onChange={(payDay) => change(d.id, { payDay })}
                />
                {!d.preset && (
                  <SelectMenu
                    ariaLabel={`Kind of ${title}`}
                    value={kind}
                    options={KINDS}
                    onChange={(value) => change(d.id, { kind: value })}
                  />
                )}
              </div>
            );
          })}

          {drafts.length > 0 && (
            <>
              <div className="space-y-1.5">
                <Label>Is {monthName(monthStart(today))} paid already?</Label>
                <div className="flex gap-2">
                  <Pill active={!alreadyPaid} onClick={() => setAlreadyPaid(false)}>
                    Not yet
                  </Pill>
                  <Pill active={alreadyPaid} onClick={() => setAlreadyPaid(true)}>
                    Yes, start from {monthName(monthStart(today, 1))}
                  </Pill>
                </div>
              </div>
              <ErrorNote text={error} />
              <Button type="submit" size="lg" className="w-full" disabled={saving}>
                {saving
                  ? "Saving..."
                  : drafts.length === 1
                    ? "Save"
                    : `Save All ${drafts.length}`}
              </Button>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditHelperDialogProps {
  view: HelperView;
  onDelete: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function EditHelperDialog({
  view,
  onDelete,
  onClose,
  onRefresh,
}: EditHelperDialogProps) {
  const { vendor } = view;
  const [name, setName] = useState(vendor.name);
  const [amount, setAmount] = useState(view.rate > 0 ? String(view.rate) : "");
  const [payDay, setPayDay] = useState(view.payDay);
  const [kind, setKind] = useState(view.kind);
  const { saving, error, setError, save } = useSaving();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a name.");
      return;
    }
    const ok = await save(() =>
      saveHelpers([
        {
          id: vendor.id,
          household_id: vendor.household_id,
          name: name.trim(),
          default_amount: Number(amount) || 0,
          kind,
          pay_day: payDay,
          due_date: dateInMonth(view.month, payDay),
        },
      ])
    );
    if (!ok) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Edit {vendor.name}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="helper-name">Name</Label>
            <Input
              id="helper-name"
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="helper-amount">Pay for each month</Label>
            <AmountInput
              id="helper-amount"
              value={amount}
              onChange={setAmount}
              step={100}
            />
            <p className="text-xs text-[#000000]/75">
              Leave it empty if it changes every month.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Pay day</Label>
            <SelectMenu
              ariaLabel="Pay day"
              value={payDay}
              options={PAY_DAYS}
              onChange={setPayDay}
            />
          </div>
          <div className="space-y-1.5">
            <Label>What is it?</Label>
            <SelectMenu
              ariaLabel="What is it"
              value={kind}
              options={KINDS}
              onChange={setKind}
            />
          </div>
          <ErrorNote text={error} />
          <div className="space-y-2">
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
            <button
              type="button"
              disabled={saving}
              onClick={onDelete}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteHelperDialog({
  view,
  onClose,
  onConfirm,
}: {
  view: HelperView;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Delete {view.vendor.name}?</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          <p className="text-sm text-[#000000]">
            What you paid before stays in your spends.
            {view.kind !== "bill" && " The absent days are removed."}
            {view.earlyLeft > 0 &&
              ` You gave ${formatCurrency(view.earlyLeft)} early. Spendli will stop counting it.`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Keep it
            </Button>
            <Button type="button" variant="danger" className="flex-1" onClick={onConfirm}>
              Delete
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
