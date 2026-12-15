"use client";

import { useState } from "react";
import {
  CalendarX2,
  HandCoins,
  MessageCircle,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addAbsence,
  removeAbsence,
  undoHelperPayment,
} from "@/lib/helper-actions";
import {
  daysText,
  monthName,
  monthStart,
  ordinal,
  paymentNote,
  placeText,
  type HelperView,
} from "@/lib/helper-pay";
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatShortDate,
  getTodayIso,
} from "@/lib/utils";
import type { HelperPayment, Profile } from "@/types/database";
import { Collapse, SmoothList } from "@/components/ui/collapse";

const FIRST_PAYMENTS = 4;

interface HelperDetailsProps {
  view: HelperView;
  members: Profile[];
  meId: string;
  onPay: () => void;
  onGiveEarly: () => void;
  onEdit: () => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function HelperDetails({
  view,
  members,
  meId,
  onPay,
  onGiveEarly,
  onEdit,
  onClose,
  onRefresh,
}: HelperDetailsProps) {
  const { vendor, kind, absences, payments } = view;
  const today = getTodayIso();
  const [pickingDay, setPickingDay] = useState(false);
  const [day, setDay] = useState("");
  const [undoId, setUndoId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { saving, error, setError, save } = useSaving();

  const absentToday = absences.find((a) => a.absent_on === today);
  const isDelivery = kind === "delivery";
  // Only the newest pay, and money given early that is still open
  const lastPay = payments.find((p) => p.kind !== "early");
  const canUndo = (p: HelperPayment) =>
    p.kind === "early"
      ? Number(p.amount || 0) <= view.earlyLeft
      : p.id === lastPay?.id;

  const who = (id: string | null) =>
    id === meId
      ? "you"
      : (members.find((m) => m.id === id)?.full_name.trim().split(/\s+/)[0] ??
        "family");

  const run = async (work: () => Promise<void>) => {
    const ok = await save(work);
    if (ok) await onRefresh();
    return ok;
  };

  async function addDay() {
    if (!day || day > today) {
      setError("Please pick a day up to today.");
      return;
    }
    if (day < monthStart(today, -1)) {
      setError("Please pick a day from this month or last month.");
      return;
    }
    if (await run(() => addAbsence(vendor, day, meId))) {
      setDay("");
      setPickingDay(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{vendor.name}</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {view.rate > 0
              ? `${formatCurrency(view.rate)} on the ${ordinal(view.payDay)} of every month`
              : `Amount changes, due on the ${ordinal(view.payDay)}`}
          </p>
        </DialogHeader>

        <div className="mt-3 space-y-4">
          <div>
            <p className="text-2xl font-medium tabular-nums text-[#000000]">
              {view.state === "done"
                ? view.status
                : view.rate > 0
                  ? `${formatCurrency(view.toPay)} to pay`
                  : "To pay"}
            </p>
            <p
              className={`text-xs ${
                view.state === "late"
                  ? "font-medium text-[#ff0054]"
                  : "text-[#000000]/75"
              }`}
            >
              {view.state === "done"
                ? `Next pay on ${formatShortDate(view.dueDate)}`
                : view.status}
              {view.earlyLeft > 0 &&
                `. ${formatCurrency(view.earlyLeft)} was given early`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {view.state !== "done" && (
              <Button type="button" className="w-full" onClick={onPay}>
                Pay
              </Button>
            )}
            {view.rate > 0 && (
              <Button
                type="button"
                variant="outline"
                className="min-w-[130px] flex-1"
                onClick={onGiveEarly}
              >
                <HandCoins className="h-4 w-4" />
                Give early
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onEdit}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
          </div>

          {kind !== "bill" && (
            <section className="space-y-2 rounded-xl bg-[#F8F9FA] p-3">
              <h3 className="text-sm font-medium text-[#000000]">
                {absences.length > 0
                  ? `${daysText(absences.length, kind)} since the last pay`
                  : isDelivery
                    ? "Days not delivered"
                    : "Absent days"}
              </h3>
              {absences.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {absences.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        disabled={saving}
                        aria-label={`Remove ${formatShortDate(a.absent_on)}`}
                        onClick={() => run(() => removeAbsence(a.id))}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#000000] disabled:opacity-50"
                      >
                        {formatShortDate(a.absent_on)}
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {!absentToday && (
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    disabled={saving}
                    onClick={() => run(() => addAbsence(vendor, today, meId))}
                  >
                    <CalendarX2 className="h-4 w-4" />
                    {isDelivery ? "Not today" : "Absent today"}
                  </Button>
                )}
                {!pickingDay && (
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setPickingDay(true)}
                  >
                    Another day
                  </Button>
                )}
              </div>
              <Collapse open={pickingDay}>
                <div className="flex gap-2">
                  <input
                    type="date"
                    aria-label="Which day"
                    value={day}
                    min={monthStart(today, -1)}
                    max={today}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setError(null);
                    }}
                    className="h-12 min-w-0 flex-1 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-base text-[#000000]"
                  />
                  <Button type="button" disabled={saving} onClick={addDay} className="h-12">
                    Add
                  </Button>
                </div>
              </Collapse>
            </section>
          )}

          <ErrorNote text={error} />

          <section>
            <h3 className="text-sm font-medium text-[#000000]">Past payments</h3>
            {payments.length === 0 ? (
              <p className="py-2 text-sm text-[#000000]/75">No payments yet.</p>
            ) : (
              <SmoothList all={showAll}>
                {(all) => (
                  <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
                    {(all ? payments : payments.slice(0, FIRST_PAYMENTS)).map((p) => (
                      <li key={p.id} className="py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm text-[#000000]">
                              {p.kind === "early" ? "Given early" : monthName(p.month)}
                              {Number(p.amount) > 0 && (
                                <span className="font-medium tabular-nums">
                                  {" "}
                                  {formatCurrency(Number(p.amount))}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#000000]/75">
                              {[
                                p.kind === "skip"
                                  ? `Marked as paid by ${who(p.paid_by)}`
                                  : Number(p.amount) > 0
                                    ? `${formatShortDate(p.paid_on)} ${placeText(p.payment_method)}, by ${who(p.paid_by)}`
                                    : "Paid with the money given early",
                                p.absent_days > 0 ? daysText(p.absent_days, kind) : "",
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </p>
                          </div>
                          <div className="flex shrink-0">
                            {p.kind !== "skip" && (
                              <a
                                href={buildWhatsAppUrl(paymentNote(p, kind))}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Send this on WhatsApp"
                                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#008000] hover:bg-[#F4F6F8]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                            )}
                            {canUndo(p) && undoId !== p.id && (
                              <button
                                type="button"
                                onClick={() => setUndoId(p.id)}
                                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-[#390099] hover:bg-[#F4F6F8]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Undo
                              </button>
                            )}
                          </div>
                        </div>
                        <Collapse open={undoId === p.id} className="mt-2">
                          <div className="space-y-2 rounded-xl bg-[#F8F9FA] p-3">
                            <p className="text-sm text-[#000000]">
                              {Number(p.amount) > 0
                                ? `The spend will be removed and ${formatCurrency(
                                    Number(p.amount)
                                  )} goes back to your ${
                                    p.payment_method === "cash" ? "cash" : "bank"
                                  }.`
                                : "It will show as not paid again."}
                            </p>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                className="flex-1"
                                disabled={saving}
                                onClick={() => setUndoId(null)}
                              >
                                Keep it
                              </Button>
                              <Button
                                type="button"
                                className="flex-1"
                                disabled={saving}
                                onClick={async () => {
                                  if (await run(() => undoHelperPayment(p.id))) {
                                    setUndoId(null);
                                  }
                                }}
                              >
                                {saving ? "Saving..." : "Undo payment"}
                              </Button>
                            </div>
                          </div>
                        </Collapse>
                      </li>
                    ))}
                  </ul>
                )}
              </SmoothList>
            )}
            {payments.length > FIRST_PAYMENTS && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className="min-h-[44px] w-full text-xs font-medium text-[#390099]"
              >
                {showAll ? "Show less" : `Show all ${payments.length}`}
              </button>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
