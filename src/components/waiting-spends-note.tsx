"use client";

import { useState } from "react";
import { CloudOff, Trash2 } from "lucide-react";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatExactAmount } from "@/lib/add-spend-helpers";
import { formatShortDate } from "@/lib/utils";
import { removeWaitingSpend, useWaitingSpends } from "@/lib/waiting-spends";

/** On every page, as long as spends wait on this phone for the internet */
export function WaitingSpendsNote({
  onTryNow,
}: {
  onTryNow: () => Promise<void>;
}) {
  const waiting = useWaitingSpends();
  const [open, setOpen] = useState(false);
  const [trying, setTrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (waiting.length === 0) return null;

  const total = waiting.reduce((sum, w) => sum + w.spend.amount, 0);
  const isOne = waiting.length === 1;
  const refused = waiting.filter((w) => w.isRefused).length;

  async function tryNow() {
    setTrying(true);
    setError(null);
    await onTryNow();
    setTrying(false);
    // Closed by itself when nothing is waiting any more
    setError("Not saved yet. Spendli keeps trying by itself.");
  }

  return (
    <div className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
      <div
        role="status"
        className="flex items-center gap-3 rounded-2xl border border-[#ff5400]/40 bg-[#ff5400]/10 py-1 pl-4 pr-1 text-sm text-[#000000]"
      >
        <CloudOff className="h-5 w-5 shrink-0 text-[#ff5400]" />
        <span className="min-w-0 flex-1 py-2">
          {refused > 0
            ? `${refused === 1 ? "1 spend" : `${refused} spends`} could not be saved`
            : `${isOne ? "1 spend is" : `${waiting.length} spends are`} waiting for internet (${formatExactAmount(total)})`}
        </span>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="min-h-[44px] shrink-0 px-3 font-medium text-[#390099]"
        >
          See
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Kept on this phone</DialogTitle>
            <p className="text-sm text-[#000000]/75">
              They are saved by themselves when the internet is back and Spendli
              is open. Until then your family does not see them, and your
              balance stays the same.
            </p>
          </DialogHeader>
          <ul className="mt-3 divide-y divide-dashed divide-[#919EAB]/25">
            {waiting.map(({ spend, hasPhoto, isRefused }) => (
              <li key={spend.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1 text-sm text-[#000000]">
                  <p className="break-words font-medium">
                    {formatExactAmount(spend.amount)} for{" "}
                    {spend.note || spend.category}
                  </p>
                  <p className="text-xs text-[#000000]/75">
                    {[
                      formatShortDate(spend.expense_date),
                      spend.payment_method === "cash" ? "Cash" : "Bank / UPI",
                      spend.is_private ? "Private" : "",
                      hasPhoto ? "With photo" : "",
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                  {isRefused && (
                    <p className="text-xs font-medium text-[#ff0054]">
                      Could not be saved. Try now, or remove it and add it
                      again.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${spend.note || spend.category}`}
                  onClick={() => void removeWaitingSpend(spend.id)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#ff0054] hover:bg-[#ff0054]/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-3">
            <ErrorNote text={error} />
            <Button
              type="button"
              className="w-full"
              disabled={trying}
              onClick={tryNow}
            >
              {trying ? "Saving..." : "Try Now"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
