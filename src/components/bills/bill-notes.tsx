"use client";

import { useState } from "react";
import { ChevronRight, ReceiptText } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { createRecordId } from "@/lib/add-spend-helpers";
import { payBill } from "@/lib/bill-actions";
import {
  dateText,
  dueText,
  matchId,
  type BillMatch,
  type BillView,
} from "@/lib/bills";
import { formatCurrency, getTodayIso } from "@/lib/utils";

const boxClass =
  "rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 text-sm text-[#000000]";

/** A spend looks like the payment of a bill. Only a person can say yes. */
export function BillMatchNote({
  match,
  onNo,
  onRefresh,
}: {
  match: BillMatch;
  onNo: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const { view, spend } = match;
  const [id] = useState(createRecordId);
  const { saving, error, save } = useSaving(
    "Could not save. Check your internet and try again."
  );

  async function yes() {
    await save(async () => {
      await payBill({
        id,
        bill: view.bill,
        kind: "linked",
        expenseId: spend.id,
        paidOn: getTodayIso(),
      });
    });
    await onRefresh();
  }

  return (
    <div className={`${boxClass} space-y-3`}>
      <p>
        <span className="font-medium">
          {spend.note || spend.category}, {formatCurrency(Number(spend.amount))}
        </span>{" "}
        was added on {dateText(spend.expense_date)}. Was that the{" "}
        {view.bill.name} due on {dateText(view.bill.due_date)}?
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => onNo(matchId(match))}
        >
          No
        </Button>
        <Button type="button" disabled={saving} onClick={yes}>
          {saving ? "Saving..." : "Yes, It Is Paid"}
        </Button>
      </div>
      <ErrorNote text={error} />
    </div>
  );
}

/** On Home: a bill that is due soon */
export function BillReminder({
  view,
  onOpen,
}: {
  view: BillView;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${boxClass} flex min-h-[56px] w-full items-center gap-3 text-left`}
    >
      <ReceiptText className="h-5 w-5 shrink-0 text-[#390099]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{view.bill.name}</span>
        <span className="block text-xs text-[#000000]/75">
          {dueText(view.bill.due_date)}
        </span>
      </span>
      {view.amount > 0 && (
        <span className="shrink-0 font-medium tabular-nums">
          {formatCurrency(view.amount)}
        </span>
      )}
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
    </button>
  );
}
