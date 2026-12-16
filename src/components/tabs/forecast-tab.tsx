"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  ReceiptText,
  Repeat,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import { BillDetails } from "@/components/bills/bill-details";
import { AddBillsDialog, EditBillDialog } from "@/components/bills/bill-forms";
import { BillMatchNote } from "@/components/bills/bill-notes";
import { PayBillDialog } from "@/components/bills/pay-bill-dialog";
import { Pill } from "@/components/budgets/parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import { UndoToast, type UndoToastState } from "@/components/ui/undo-toast";
import { changeBill, undoBillPayment } from "@/lib/bill-actions";
import {
  billKey,
  dateText,
  dueGroup,
  dueText,
  findBills,
  matchId,
  USUAL_BILLS,
  yearlyCost,
  type BillMatch,
  type BillView,
  type DueGroup,
} from "@/lib/bills";
import { errorText } from "@/lib/budget-actions";
import type { HelperView } from "@/lib/helper-pay";
import { addMonths, currentMonth } from "@/lib/past-months";
import { usePastSpends } from "@/lib/use-past-spends";
import { formatCurrency } from "@/lib/utils";
import type {
  Bill,
  BillPayment,
  BudgetJar,
  Expense,
  Household,
  Profile,
} from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

const CLOSED_KEY = "spendli_found_bills_closed";

interface ForecastTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  /** Stopped ones too */
  bills: Bill[];
  views: BillView[];
  payments: BillPayment[];
  helpers: HelperView[];
  /** The last two months */
  recentExpenses: Expense[];
  matches: BillMatch[];
  onNotThisBill: (id: string) => void;
  /** not-set-up: migration 015 has not been run in Supabase yet */
  problem: "not-set-up" | "not-loaded" | null;
  /** Tapped on Home, so its window opens right away */
  openBillId: string | null;
  onOpenHelpers: () => void;
  onRefresh: () => Promise<void>;
}

type OpenDialog =
  | { kind: "add"; startWith?: string }
  | { kind: "details" | "pay" | "edit"; id: string };

const GROUP_TITLES: Record<DueGroup, string> = {
  late: "Late",
  week: "In the next 7 days",
  month: "Later this month",
  after: "After this month",
};

function Row({
  icon: Icon,
  name,
  line,
  amount,
  isLate,
  isDone,
  onOpen,
  onPay,
}: {
  icon: typeof ReceiptText;
  name: string;
  line: string;
  /** 0 = not known */
  amount: number;
  isLate?: boolean;
  isDone?: boolean;
  onOpen?: () => void;
  onPay?: () => void;
}) {
  const content = (
    <>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          isDone
            ? "bg-[#008000]/10 text-[#008000]"
            : "bg-[#390099]/10 text-[#390099]"
        }`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-medium text-[#000000]">
            {name}
          </span>
          {amount > 0 && (
            <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
              {formatCurrency(amount)}
            </span>
          )}
        </span>
        <span
          className={`flex items-center gap-1 text-xs ${
            isLate ? "font-medium text-[#ff0054]" : "text-[#000000]/75"
          }`}
        >
          {isLate && <TriangleAlert className="h-3.5 w-3.5 shrink-0" />}
          {line}
        </span>
      </span>
    </>
  );
  const boxClass =
    "flex min-h-[64px] min-w-0 flex-1 items-center gap-3 rounded-2xl py-2.5 pl-3.5 pr-2 text-left";
  return (
    <li className="flex items-center rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple pr-3">
      {onOpen ? (
        <button type="button" onClick={onOpen} className={boxClass}>
          {content}
        </button>
      ) : (
        <div className={boxClass}>{content}</div>
      )}
      {onPay ? (
        <button
          type="button"
          aria-label={`Pay ${name}`}
          onClick={onPay}
          className={buttonVariants({ size: "sm", className: "shrink-0" })}
        >
          Pay
        </button>
      ) : (
        onOpen && (
          <ChevronRight
            aria-hidden
            className="h-4 w-4 shrink-0 text-[#000000]/65"
          />
        )
      )}
    </li>
  );
}

const listClass = "grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3";

/** A list that opens on tap */
function Folded({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={title} className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-base font-medium text-[#000000]"
      >
        {title}
        <ChevronDown
          className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <Collapse open={open}>
        <ul className={listClass}>{children}</ul>
      </Collapse>
    </section>
  );
}

export function ForecastTab({
  profile,
  household,
  members,
  jars,
  bills,
  views,
  payments,
  helpers,
  recentExpenses,
  matches,
  onNotThisBill,
  problem,
  openBillId,
  onOpenHelpers,
  onRefresh,
}: ForecastTabProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(
    openBillId ? { kind: "details", id: openBillId } : null
  );
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const [closedFound, setClosedFound] = useState("");
  const isReady = problem === null;

  useEffect(() => {
    setClosedFound(window.localStorage.getItem(CLOSED_KEY) ?? "");
  }, []);

  // The last year, loaded once: for bills not added yet, and for older payments
  const month = currentMonth();
  const { byMonth } = usePastSpends(
    household.id,
    addMonths(month, -12),
    month,
    household.id
  );
  const pastSpends = useMemo(
    () =>
      Object.keys(byMonth).length
        ? Object.values(byMonth)
            .flat()
            .filter((e) => !e.is_private)
        : null,
    [byMonth]
  );
  const found = useMemo(
    () =>
      findBills(
        pastSpends ?? [],
        bills,
        helpers.map((h) => h.vendor)
      ),
    [pastSpends, bills, helpers]
  );
  const foundNames = found.map((f) => f.name).join("|");

  const helperGroup = (h: HelperView) => dueGroup(h.dueDate);
  const dueHelpers = helpers.filter((h) => h.state !== "done");
  const dueBills = views.filter((v) => v.group !== "after");
  const unpaid = [
    ...dueBills.map((v) => ({
      name: v.bill.name,
      date: v.bill.due_date,
      amount: v.amount,
    })),
    ...dueHelpers.map((h) => ({
      name: h.vendor.name,
      date: h.dueDate,
      amount: h.rate > 0 ? h.toPay : 0,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const total = unpaid.reduce((sum, b) => sum + b.amount, 0);
  const hasOpenAmount = unpaid.some((b) => b.amount <= 0);
  const late = unpaid.filter((b) => dueGroup(b.date) === "late").length;
  const next = unpaid.find((b) => dueGroup(b.date) !== "late");

  const inMonth = (iso: string) => iso.slice(0, 7) === month;
  const paidBills = payments.filter((p) => inMonth(p.paid_on));
  const paidHelpers = helpers.flatMap((h) =>
    h.payments
      .filter((p) => p.kind !== "skip" && inMonth(p.paid_on))
      .map((payment) => ({ payment, view: h }))
  );
  const paidTotal = [
    ...paidBills,
    ...paidHelpers.map((h) => h.payment),
  ].reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const money =
    Number(household.cash_in_hand_balance || 0) +
    Number(household.bank_balance || 0);
  // Families who do not keep their balance in Spendli have zero here
  const isShort = money > 0 && total > money;

  const subscriptions = views.filter((v) => v.bill.is_subscription);
  const subscriptionCost = subscriptions.reduce((t, v) => t + yearlyCost(v), 0);
  const stopped = bills.filter((b) => b.status === "stopped");

  const open =
    dialog && dialog.kind !== "add"
      ? views.find((v) => v.bill.id === dialog.id)
      : undefined;
  const close = () => setDialog(null);

  const showUndo = (paymentId: string, message: string) =>
    setToast({
      id: paymentId,
      message,
      tone: "success",
      onUndo: async () => {
        try {
          await undoBillPayment(paymentId);
        } catch (problem) {
          setToast({
            id: `undo-${paymentId}`,
            message: errorText(problem, "Could not undo. Please try again."),
            tone: "error",
          });
        }
        await onRefresh();
      },
    });

  async function startAgain(bill: Bill) {
    try {
      await changeBill(bill, { status: "active" });
    } catch (problem) {
      setToast({
        id: `start-${bill.id}`,
        message: errorText(problem, "Could not save. Please try again."),
        tone: "error",
      });
    }
    await onRefresh();
  }

  const billRow = (view: BillView) => (
    <Row
      key={view.bill.id}
      icon={view.bill.is_subscription ? Repeat : ReceiptText}
      name={view.bill.name}
      line={dueText(view.bill.due_date)}
      amount={view.amount}
      isLate={view.group === "late"}
      onOpen={() => setDialog({ kind: "details", id: view.bill.id })}
      onPay={
        view.group === "after"
          ? undefined
          : () => setDialog({ kind: "pay", id: view.bill.id })
      }
    />
  );

  const isEmpty = views.length === 0 && helpers.length === 0;
  const taken = new Set(helpers.map((h) => billKey(h.vendor.name)));
  const foundKeys = new Set(found.map((f) => billKey(f.name)));

  return (
    <div className="space-y-5">
      <PageTitle
        title="Upcoming Bills"
        detail="See what is due next and mark it as paid"
      />

      {!isReady && (
        <p
          role="status"
          className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
        >
          {problem === "not-loaded"
            ? "Could not load your bills. Check your internet and open Spendli again."
            : "This page is being updated. Your bills will show here a little later."}
        </p>
      )}

      {isEmpty ? (
        isReady && (
          <Card>
            <CardContent className="space-y-4 px-4 pb-5 pt-5 sm:px-6 sm:pt-5">
              <div>
                <h2 className="text-base font-medium text-[#000000]">
                  Which bills do you pay?
                </h2>
                <p className="text-sm text-[#000000]/75">
                  Add them once. Spendli brings them back on time and keeps what
                  you paid.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {found.map((f) => (
                  <Pill
                    key={f.name}
                    active={false}
                    onClick={() => setDialog({ kind: "add", startWith: f.name })}
                  >
                    {f.name} • {formatCurrency(f.amount)}
                  </Pill>
                ))}
                {USUAL_BILLS.filter(
                  (b) =>
                    !taken.has(billKey(b.name)) && !foundKeys.has(billKey(b.name))
                ).map((b) => (
                  <Pill
                    key={b.name}
                    active={false}
                    onClick={() => setDialog({ kind: "add", startWith: b.name })}
                  >
                    {b.name}
                  </Pill>
                ))}
                <Pill
                  active={false}
                  onClick={() => setDialog({ kind: "add", startWith: "" })}
                >
                  Another bill
                </Pill>
              </div>
            </CardContent>
          </Card>
        )
      ) : (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
            <div className="min-w-0">
              <p className="text-sm text-[#000000]">
                {unpaid.length === 0 ? "This month" : "Still to pay"}
              </p>
              <p className="text-[28px] font-medium leading-tight tabular-nums text-[#000000]">
                {unpaid.length === 0
                  ? "All paid"
                  : total > 0
                    ? formatCurrency(total)
                    : `${unpaid.length} left`}
              </p>
              <p className="text-sm text-[#000000]/75">
                {[
                  late > 0 ? `${late} late` : "",
                  next ? `Next: ${next.name}, ${dateText(next.date)}` : "",
                  hasOpenAmount && total > 0
                    ? "plus bills without an amount"
                    : "",
                  paidTotal > 0
                    ? `${formatCurrency(paidTotal)} already paid`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
              {isShort && (
                <p className="mt-1 flex items-start gap-1.5 text-sm font-medium text-[#ff0054]">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  Your cash and bank have {formatCurrency(money)}. That is{" "}
                  {formatCurrency(total - money)} short.
                </p>
              )}
            </div>
            {isReady && (
              <Button
                type="button"
                className="shrink-0"
                onClick={() => setDialog({ kind: "add" })}
              >
                <Plus className="h-4 w-4" />
                Add
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {matches.map((match) => (
        <BillMatchNote
          key={matchId(match)}
          match={match}
          onNo={onNotThisBill}
          onRefresh={onRefresh}
        />
      ))}

      {isReady && !isEmpty && found.length > 0 && foundNames !== closedFound && (
        <div className="flex items-center gap-1 rounded-2xl border border-[#390099]/30 bg-[#390099]/5 py-1 pl-4 pr-1 text-sm text-[#000000] dark:border-[#b79cff]/40 dark:bg-[#b79cff]/10">
          <span className="min-w-0 flex-1 py-2">
            {found.length === 1
              ? `${found[0].name} is in your spends, but not in this list.`
              : `${found.length} bills are in your spends, but not in this list.`}
          </span>
          <button
            type="button"
            onClick={() => setDialog({ kind: "add" })}
            className="min-h-[44px] shrink-0 px-3 font-medium text-[#390099]"
          >
            See
          </button>
          <button
            type="button"
            aria-label="Close this message"
            onClick={() => {
              setClosedFound(foundNames);
              window.localStorage.setItem(CLOSED_KEY, foundNames);
            }}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {(["late", "week", "month"] as const).map((group) => {
        const groupBills = dueBills.filter((v) => v.group === group);
        const groupHelpers = dueHelpers.filter((h) => helperGroup(h) === group);
        if (!groupBills.length && !groupHelpers.length) return null;
        return (
          <section
            key={group}
            aria-label={GROUP_TITLES[group]}
            className="space-y-2.5"
          >
            <h2 className="text-base font-medium text-[#000000]">
              {GROUP_TITLES[group]}
            </h2>
            <ul className={listClass}>
              {groupBills.map(billRow)}
              {groupHelpers.map((h) => (
                <Row
                  key={h.vendor.id}
                  icon={UserRound}
                  name={h.vendor.name}
                  line={`${dueText(h.dueDate)} • Pay in Monthly Payments`}
                  amount={h.rate > 0 ? h.toPay : 0}
                  isLate={group === "late"}
                  onOpen={onOpenHelpers}
                />
              ))}
            </ul>
          </section>
        );
      })}

      {(paidBills.length > 0 || paidHelpers.length > 0) && (
        <Folded
          title={`Paid this month (${paidBills.length + paidHelpers.length})`}
        >
          {paidBills.map((p) => {
            const bill = bills.find((b) => b.id === p.bill_id);
            return (
              <Row
                key={p.id}
                icon={Check}
                name={bill?.name ?? "Bill"}
                line={
                  p.kind === "skip"
                    ? "Skipped this time"
                    : `Paid on ${dateText(p.paid_on)}`
                }
                amount={Number(p.amount)}
                isDone={p.kind !== "skip"}
                onOpen={
                  bill?.status === "active"
                    ? () => setDialog({ kind: "details", id: bill.id })
                    : undefined
                }
              />
            );
          })}
          {paidHelpers.map(({ payment, view }) => (
            <Row
              key={payment.id}
              icon={Check}
              name={view.vendor.name}
              line={`Paid on ${dateText(payment.paid_on)} • Monthly Payments`}
              amount={Number(payment.amount)}
              isDone
              onOpen={onOpenHelpers}
            />
          ))}
        </Folded>
      )}

      {views.some((v) => v.group === "after") && (
        <Folded
          title={`After this month (${views.filter((v) => v.group === "after").length})`}
        >
          {views.filter((v) => v.group === "after").map(billRow)}
        </Folded>
      )}

      {subscriptions.length > 0 && (
        <Folded
          title={
            subscriptionCost > 0
              ? `Subscriptions cost ${formatCurrency(subscriptionCost)} a year`
              : `Subscriptions (${subscriptions.length})`
          }
        >
          {[...subscriptions]
            .sort((a, b) => yearlyCost(b) - yearlyCost(a))
            .map((v) => (
              <Row
                key={v.bill.id}
                icon={Repeat}
                name={v.bill.name}
                line="In a year"
                amount={yearlyCost(v)}
                onOpen={() => setDialog({ kind: "details", id: v.bill.id })}
              />
            ))}
        </Folded>
      )}

      {stopped.length > 0 && (
        <Folded title={`Stopped (${stopped.length})`}>
          {stopped.map((bill) => (
            <li
              key={bill.id}
              className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple pl-4 pr-2 text-sm text-[#000000]"
            >
              <span className="min-w-0 truncate">{bill.name}</span>
              <button
                type="button"
                aria-label={`Start ${bill.name} again`}
                onClick={() => startAgain(bill)}
                className="min-h-[44px] shrink-0 px-2 text-sm font-medium text-[#390099]"
              >
                Start again
              </button>
            </li>
          ))}
        </Folded>
      )}

      {dialog?.kind === "add" && (
        <AddBillsDialog
          householdId={household.id}
          jars={jars}
          bills={views}
          helpers={helpers}
          found={found}
          startWith={dialog.startWith}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "details" && (
        <BillDetails
          view={open}
          members={members}
          pastSpends={pastSpends}
          onPay={() => setDialog({ kind: "pay", id: open.bill.id })}
          onEdit={() => setDialog({ kind: "edit", id: open.bill.id })}
          onClose={close}
          onSkipped={showUndo}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "pay" && (
        <PayBillDialog
          view={open}
          profile={profile}
          household={household}
          jars={jars}
          spends={recentExpenses}
          payments={payments}
          onClose={close}
          onPaid={showUndo}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "edit" && (
        <EditBillDialog
          view={open}
          jars={jars}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      <UndoToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
