"use client";

import { useState, type FormEvent } from "react";
import { MessageCircleQuestion } from "lucide-react";
import {
  useBigSpends,
  type AskStart,
} from "@/components/big-spends/big-spends-provider";
import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createRecordId } from "@/lib/add-spend-helpers";

/** Tells the family what somebody would like to buy */
export function AskDialog({
  start,
  onClose,
}: {
  start: AskStart;
  onClose: () => void;
}) {
  const bigSpends = useBigSpends();
  // Same id on every try, so the family is never asked twice
  const [id] = useState(createRecordId);
  const [what, setWhat] = useState(start.what ?? "");
  const [amount, setAmount] = useState(
    start.amount ? String(start.amount) : ""
  );
  const [note, setNote] = useState("");
  const { saving, error, setError, save } = useSaving(
    "Not sent. Check your internet and try again."
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!what.trim()) return setError("Please write what you want to buy.");
    if (!(Number(amount) > 0)) return setError("Please enter the price.");
    const sent = await save(async () => {
      await bigSpends?.send({
        id,
        what: what.trim(),
        amount: Number(amount),
        note: note.trim() || null,
      });
    });
    if (sent) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Ask your family</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            They can answer Yes or Let&apos;s talk.
          </p>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ask-what">What do you want to buy?</Label>
            <Input
              id="ask-what"
              autoComplete="off"
              maxLength={80}
              placeholder="Like a washing machine"
              value={what}
              onChange={(e) => {
                setWhat(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ask-amount">About how much?</Label>
            <AmountInput
              id="ask-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ask-note">Why? (only if you want)</Label>
            <Input
              id="ask-note"
              autoComplete="off"
              maxLength={200}
              placeholder="Like: the old one stopped working"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <ErrorNote text={error} />
          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            <MessageCircleQuestion />
            {saving ? "Sending..." : "Ask Family"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
