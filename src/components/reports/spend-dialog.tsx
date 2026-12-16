"use client";

import { useState, type FormEvent } from "react";
import { Image as ImageIcon, Lock, Pencil, Trash2 } from "lucide-react";
import {
  AmountInput,
  ErrorNote,
  Pill,
  useSaving,
} from "@/components/budgets/parts";
import { SpendReplies } from "@/components/replies/spend-replies";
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
import { formatExactAmount } from "@/lib/add-spend-helpers";
import { NO_BUDGET } from "@/lib/past-months";
import { changeSpend, getBillPhoto } from "@/lib/spend-actions";
import { toSpendCategory } from "@/lib/spend-categories";
import type { BudgetJar, Expense, PaymentMethod } from "@/types/database";

interface SpendDialogProps {
  spend: Expense;
  who: string;
  isMine: boolean;
  jars: BudgetJar[];
  onClose: () => void;
  onDelete: () => void;
  onChanged: () => Promise<void>;
}

const longDate = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function SpendDialog(props: SpendDialogProps) {
  const { spend, onClose } = props;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-words">
            {editing ? "Change this spend" : spend.note || spend.category}
          </DialogTitle>
        </DialogHeader>
        {editing ? (
          <EditForm {...props} onBusy={setBusy} />
        ) : (
          <Details {...props} onEdit={() => setEditing(true)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Details({
  spend,
  who,
  isMine,
  jars,
  onEdit,
  onDelete,
}: SpendDialogProps & { onEdit: () => void }) {
  const rows = [
    ["Budget", jars.find((j) => j.id === spend.jar_id)?.name ?? NO_BUDGET],
    ["Type", toSpendCategory(spend.category, spend.note ?? "")],
    ["Who", who],
    ["When", longDate(spend.expense_date)],
    [
      "Paid from",
      spend.payment_method === "cash" ? "Cash in hand" : "Bank or UPI",
    ],
  ];
  return (
    <div className="mt-2 space-y-4">
      <p className="text-3xl font-medium tabular-nums text-[#000000]">
        {formatExactAmount(Number(spend.amount))}
      </p>
      {spend.is_private && (
        <p className="flex items-center gap-2 text-sm text-[#000000]">
          <Lock className="h-4 w-4 shrink-0" />
          Private. Only you can see this.
        </p>
      )}
      <dl className="divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-4 py-2.5 text-sm"
          >
            <dt className="shrink-0 text-[#000000]/75">{label}</dt>
            <dd className="min-w-0 break-words text-right font-medium text-[#000000]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {spend.receipt_url && <BillPhoto path={spend.receipt_url} />}
      <SpendReplies spend={spend} />
      {isMine ? (
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
            Change
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onDelete}
            className="text-[#ff0054]"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      ) : (
        <p className="text-xs text-[#000000]/75">
          Only the person who added this can change or delete it.
        </p>
      )}
    </div>
  );
}

function BillPhoto({ path }: { path: string }) {
  const [state, setState] = useState<"closed" | "loading" | "failed">("closed");
  const [url, setUrl] = useState<string | null>(null);

  async function open() {
    setState("loading");
    setUrl(null);
    try {
      setUrl(await getBillPhoto(path));
    } catch {
      setState("failed");
    }
  }

  if (url && state !== "failed") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="The bill. Opens in full size."
          onError={() => setState("failed")}
          className="max-h-72 w-full rounded-xl border border-[#DFE3E8] object-contain"
        />
      </a>
    );
  }
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={state === "loading"}
        onClick={open}
      >
        <ImageIcon className="h-4 w-4 text-[#390099]" />
        {state === "loading"
          ? "Opening..."
          : state === "failed"
          ? "Try again"
          : "See the bill photo"}
      </Button>
      <ErrorNote
        text={state === "failed" ? "Could not open the bill photo." : null}
      />
    </div>
  );
}

function EditForm({
  spend,
  jars,
  onClose,
  onChanged,
  onBusy,
}: SpendDialogProps & { onBusy: (busy: boolean) => void }) {
  // A helper's pay has its own record, so its amount is changed over there
  const isHelperPay = Boolean(spend.vendor_id);
  const startJar = jars.find((j) => j.id === spend.jar_id)?.id ?? "";
  const [amount, setAmount] = useState(String(Number(spend.amount)));
  const [note, setNote] = useState(spend.note ?? "");
  const [jarId, setJarId] = useState(startJar);
  const [day, setDay] = useState(spend.expense_date);
  const [method, setMethod] = useState<PaymentMethod>(
    spend.payment_method === "cash" ? "cash" : "bank"
  );
  const { saving, error, setError, save } = useSaving(
    "Could not save. Check your internet and try again."
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(Number(amount) > 0)) {
      setError("Please enter the amount.");
      return;
    }
    if (!day) {
      setError("Please choose the day.");
      return;
    }
    // A new budget usually means the type was wrong too
    const jar = jars.find((j) => j.id === jarId);
    const jarType = jar && jarId !== startJar ? toSpendCategory(jar.name) : "";
    onBusy(true);
    const ok = await save(() =>
      changeSpend(spend.id, {
        amount: Number(amount),
        note: note.trim(),
        category: jarType && jarType !== "Others" ? jarType : spend.category,
        jarId,
        method,
        day,
      })
    );
    onBusy(false);
    if (!ok) return;
    onClose();
    await onChanged();
  }

  return (
    <form noValidate onSubmit={submit} className="mt-3 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="spend-note">What was it for?</Label>
        <Input
          id="spend-note"
          autoComplete="off"
          maxLength={500}
          placeholder={spend.category}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Budget</Label>
        <SelectMenu
          ariaLabel="Budget"
          value={jarId}
          options={[
            ...jars.map((j) => ({ value: j.id, label: j.name })),
            { value: "", label: NO_BUDGET },
          ]}
          onChange={setJarId}
        />
      </div>
      {isHelperPay ? (
        <p className="rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-3 text-sm text-[#000000]">
          This is a helper&apos;s pay. To change the amount or the day, undo the
          payment on the Helpers &amp; Monthly Pay page and pay again.
        </p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="spend-amount">Amount</Label>
            <AmountInput
              id="spend-amount"
              value={amount}
              onChange={(value) => {
                setAmount(value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spend-day">When?</Label>
            <Input
              id="spend-day"
              type="date"
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Paid from</Label>
            <div className="flex gap-2">
              <Pill active={method === "cash"} onClick={() => setMethod("cash")}>
                Cash in hand
              </Pill>
              <Pill active={method === "bank"} onClick={() => setMethod("bank")}>
                Bank or UPI
              </Pill>
            </div>
            <p className="text-xs text-[#000000]/75">
              Your cash and bank balance will be corrected too.
            </p>
          </div>
        </>
      )}
      <ErrorNote text={error} />
      <Button type="submit" size="lg" className="w-full" disabled={saving}>
        {saving ? "Saving..." : "Save Changes"}
      </Button>
    </form>
  );
}
