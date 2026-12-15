"use client";

import { useState } from "react";
import { Ban, Pencil, SkipForward } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createRecordId } from "@/lib/add-spend-helpers";
import { changeBill, payBill, undoBillPayment } from "@/lib/bill-actions";
import {
  billHistory,
  dateText,
  dueText,
  EVERY_OPTIONS,
  nextDate,
  yearlyCost,
  type BillView,
} from "@/lib/bills";
import { formatCurrency, getTodayIso } from "@/lib/utils";
import type { Expense, Profile } from "@/types/database";
import { Collapse, SmoothList } from "@/components/ui/collapse";

const SHORT_LIST = 4;

const buttonClass =
  "inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-sm font-medium text-[#000000] hover:bg-[#F8F9FA] disabled:opacity-50";

interface BillDetailsProps {
  view: BillView;
  members: Profile[];
  /** Spends of the last year. Null while they are not loaded. */
  pastSpends: Expense[] | null;
  onPay: () => void;
  onEdit: () => void;
  onClose: () => void;
  /** Shows the Undo message */
  onSkipped: (paymentId: string, message: string) => void;
  onRefresh: () => Promise<void>;
}

export function BillDetails({
  view,
  members,
  pastSpends,
  onPay,
  onEdit,
  onClose,
  onSkipped,
  onRefresh,
}: BillDetailsProps) {
  const { bill, amount } = view;
  const [skipId] = useState(createRecordId);
  const [stopping, setStopping] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { saving, error, save } = useSaving(
    "Could not save. Check your internet and try again."
  );

  const history = billHistory(view, pastSpends ?? []);
  const latest = view.payments[0];
  const canUndo = latest?.next_due === bill.due_date;
  const every = EVERY_OPTIONS.find((o) => o.value === bill.every_months)?.label;
  const nameOf = (id: string | null) =>
    members.find((m) => m.id === id)?.full_name;

  async function skip() {
    const next = nextDate(bill.due_date, bill.due_day, bill.every_months);
    const ok = await save(async () => {
      await payBill({ id: skipId, bill, kind: "skip", paidOn: getTodayIso() });
    });
    if (ok) {
      onClose();
      onSkipped(skipId, `Skipped until ${dateText(next)}`);
    }
    await onRefresh();
  }

  async function stop() {
    if (await save(() => changeBill(bill, { status: "stopped" }))) onClose();
    await onRefresh();
  }

  async function undo() {
    if (await save(() => undoBillPayment(latest.id))) onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-words">{bill.name}</DialogTitle>
          <p
            className={`text-sm ${
              view.group === "late"
                ? "font-medium text-[#ff0054]"
                : "text-[#000000]/75"
            }`}
          >
            {dueText(bill.due_date)}
          </p>
        </DialogHeader>

        <div className="mt-3 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-medium tabular-nums text-[#000000]">
                {amount > 0 ? formatCurrency(amount) : "Amount changes"}
              </p>
              <p className="text-sm text-[#000000]/75">
                {every}
                {bill.every_months < 12 && amount > 0
                  ? ` • ${formatCurrency(yearlyCost(view))} a year`
                  : ""}
              </p>
            </div>
            <Button type="button" disabled={saving} onClick={onPay}>
              Mark Paid
            </Button>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={skip}
              className={buttonClass}
            >
              <SkipForward className="h-4 w-4 text-[#390099]" />
              Skip this time
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onEdit}
              className={buttonClass}
            >
              <Pencil className="h-4 w-4 text-[#390099]" />
              Change
            </button>
          </div>

          <section aria-label="Paid before">
            <h3 className="text-sm font-medium text-[#000000]">Paid before</h3>
            {history.length > 0 ? (
              <SmoothList all={showAll} className="mt-1">
                {(all) => (
                  <ul className="divide-y divide-dashed divide-[#919EAB]/25 dark:divide-white/10">
                    {(all ? history : history.slice(0, SHORT_LIST)).map((h) => {
                      const details =
                        h.kind === "skip"
                          ? ["Skipped"]
                          : [
                              nameOf(h.paidBy) ?? "",
                              h.change !== null && Math.abs(h.change) >= 1
                                ? `${formatCurrency(Math.abs(h.change))} ${
                                    h.change > 0 ? "more" : "less"
                                  } than the time before`
                                : "",
                            ].filter(Boolean);
                      return (
                        <li
                          key={h.id}
                          className="flex items-start justify-between gap-3 py-2.5 text-sm text-[#000000]"
                        >
                          <span className="min-w-0">
                            <span className="block">{dateText(h.date)}</span>
                            <span className="block text-xs text-[#000000]/75">
                              {details.join(" • ")}
                            </span>
                            {canUndo && h.id === latest.id && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={undo}
                                className="-mb-2 min-h-[44px] text-xs font-medium text-[#390099]"
                              >
                                {h.kind === "skip"
                                  ? "Not skipped? Undo"
                                  : "Not paid? Undo"}
                              </button>
                            )}
                          </span>
                          {h.kind !== "skip" && (
                            <span className="shrink-0 font-medium tabular-nums">
                              {h.amount > 0 ? formatCurrency(h.amount) : "Paid"}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SmoothList>
            ) : (
              <p className="mt-1 text-sm text-[#000000]/75">
                {pastSpends
                  ? "Nothing yet."
                  : "Older payments are not loaded yet."}
              </p>
            )}
            {history.length > SHORT_LIST && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className="min-h-[44px] text-sm font-medium text-[#390099]"
              >
                {showAll ? "Show less" : `See all (${history.length})`}
              </button>
            )}
          </section>

          <Collapse open={stopping}>
            <div className="space-y-3 rounded-xl border border-[#ff0054]/40 p-3">
              <p className="text-sm text-[#000000]">
                {bill.name} will not come back here. Your old spends stay.
                {bill.is_subscription &&
                  " Spendli cannot cancel it for you, so please cancel it in the app or shop too."}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setStopping(false)}
                >
                  Keep
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={saving}
                  onClick={stop}
                >
                  {saving ? "Stopping..." : "Stop"}
                </Button>
              </div>
            </div>
          </Collapse>
          <Collapse open={!stopping}>
            <button
              type="button"
              onClick={() => setStopping(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#ff0054]"
            >
              <Ban className="h-4 w-4" />
              {bill.is_subscription ? "Stop this subscription" : "Stop this bill"}
            </button>
          </Collapse>
          <ErrorNote text={error} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
