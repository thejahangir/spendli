"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Newspaper,
  Plus,
  ReceiptText,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Pill } from "@/components/budgets/parts";
import { HelperDetails } from "@/components/helpers/helper-details";
import {
  AddHelpersDialog,
  DeleteHelperDialog,
  EditHelperDialog,
} from "@/components/helpers/helper-forms";
import { PayDialog } from "@/components/helpers/pay-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import {
  daysText,
  HELPER_PRESETS,
  type HelperView,
} from "@/lib/helper-pay";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type {
  BudgetJar,
  HelperKind,
  Household,
  Profile,
  Vendor,
} from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

interface VendorsTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  helpers: HelperView[];
  /** not-set-up: migration 011 has not been run in Supabase yet */
  problem: "not-set-up" | "not-loaded" | null;
  onDeleteHelper: (vendor: Vendor) => void;
  onRefresh: () => Promise<void>;
}

type OpenDialog =
  | { kind: "add"; startWith?: string }
  | { kind: "details" | "pay" | "early" | "edit" | "delete"; id: string };

const KIND_ICONS: Record<HelperKind, typeof UserRound> = {
  person: UserRound,
  delivery: Newspaper,
  bill: ReceiptText,
};

function HelperRow({
  view,
  onOpen,
  onPay,
}: {
  view: HelperView;
  onOpen: () => void;
  onPay?: () => void;
}) {
  const Icon = KIND_ICONS[view.kind];
  const isDone = view.state === "done";
  const paid = isDone
    ? view.payments.find((p) => p.kind === "full" && view.status.startsWith("Paid"))
    : undefined;
  const amount = paid ? Number(paid.amount) : view.rate > 0 ? view.toPay : null;
  const extras = isDone
    ? []
    : [
        view.absences.length > 0 ? daysText(view.absences.length, view.kind) : "",
        view.earlyLeft > 0 ? `${formatCurrency(view.earlyLeft)} given early` : "",
      ].filter(Boolean);

  return (
    <li className="flex items-center rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple pr-3">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-3.5 pr-2 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-medium text-[#000000]">
              {view.vendor.name}
            </span>
            {amount !== null && (
              <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                {formatCurrency(amount)}
              </span>
            )}
          </span>
          <span
            className={`flex items-center gap-1 text-xs ${
              view.state === "late"
                ? "font-medium text-[#ff0054]"
                : isDone && paid
                  ? "text-[#008000]"
                  : "text-[#000000]/75"
            }`}
          >
            {view.state === "late" && (
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            )}
            {view.status}
          </span>
          {extras.length > 0 && (
            <span className="block text-xs text-[#000000]/75">
              {extras.join(" • ")}
            </span>
          )}
        </span>
      </button>
      {onPay ? (
        <button
          type="button"
          aria-label={`Pay ${view.vendor.name}`}
          onClick={onPay}
          className={buttonVariants({ size: "sm", className: "shrink-0" })}
        >
          Pay
        </button>
      ) : (
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#000000]/65" />
      )}
    </li>
  );
}

export function VendorsTab({
  profile,
  household,
  members,
  jars,
  helpers,
  problem,
  onDeleteHelper,
  onRefresh,
}: VendorsTabProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [showDone, setShowDone] = useState(false);
  const close = () => setDialog(null);
  const isReady = problem === null;

  const toPay = helpers.filter((h) => h.state !== "done");
  const done = helpers.filter((h) => h.state === "done");
  const total = toPay.reduce((sum, h) => sum + h.toPay, 0);
  const late = toPay.filter((h) => h.state === "late").length;
  const next = toPay.find((h) => h.state !== "late");
  const hasOpenAmount = toPay.some((h) => h.rate <= 0);
  const open =
    dialog && dialog.kind !== "add"
      ? helpers.find((h) => h.vendor.id === dialog.id)
      : undefined;

  const row = (view: HelperView) => (
    <HelperRow
      key={view.vendor.id}
      view={view}
      onOpen={() => isReady && setDialog({ kind: "details", id: view.vendor.id })}
      onPay={
        isReady && view.state !== "done"
          ? () => setDialog({ kind: "pay", id: view.vendor.id })
          : undefined
      }
    />
  );
  const listClass = "grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3";

  return (
    <div className="space-y-5">
      <PageTitle
        title="Monthly Payments"
        detail="Maid, milk, newspaper and all you pay every month"
      />

      {!isReady && (
        <p
          role="status"
          className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
        >
          {problem === "not-loaded"
            ? "Could not load your helpers. Check your internet and open Spendli again."
            : "This page is being updated. You can see your helpers, but paying and changing them will work a little later."}
        </p>
      )}

      {helpers.length === 0 ? isReady && (
        <Card>
          <CardContent className="space-y-4 px-4 pb-5 pt-5 sm:px-6 sm:pt-5">
            <div>
              <h2 className="text-base font-medium text-[#000000]">
                Who do you pay every month?
              </h2>
              <p className="text-sm text-[#000000]/75">
                Spendli reminds you, takes off absent days and keeps every
                payment.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {HELPER_PRESETS.map((p) => (
                <Pill
                  key={p.label}
                  active={false}
                  onClick={() => setDialog({ kind: "add", startWith: p.label })}
                >
                  {p.label}
                </Pill>
              ))}
              <Pill active={false} onClick={() => setDialog({ kind: "add" })}>
                Someone else
              </Pill>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="flex items-center justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
              <div>
                <p className="text-sm text-[#000000]">
                  {toPay.length === 0 ? "This month" : "Still to pay"}
                </p>
                <p className="text-[28px] font-medium leading-tight tabular-nums text-[#000000]">
                  {toPay.length === 0
                    ? "All paid"
                    : total > 0
                      ? formatCurrency(total)
                      : `${toPay.length} left`}
                </p>
                {toPay.length > 0 && (
                  <p className="text-sm text-[#000000]/75">
                    {[
                      late > 0 ? `${late} late` : "",
                      next
                        ? `Next: ${next.vendor.name} on ${formatShortDate(next.dueDate)}`
                        : "",
                      hasOpenAmount && total > 0 ? "plus bills that change" : "",
                    ]
                      .filter(Boolean)
                      .join(" • ")}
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

          {toPay.length > 0 && (
            <section aria-label="To pay" className="space-y-2.5">
              <h3 className="text-base font-medium text-[#000000]">To pay</h3>
              <ul className={listClass}>{toPay.map(row)}</ul>
            </section>
          )}

          {done.length > 0 && (
            <section aria-label="Nothing to pay now" className="space-y-2.5">
              <button
                type="button"
                aria-expanded={showDone || toPay.length === 0}
                disabled={toPay.length === 0}
                onClick={() => setShowDone((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between text-left text-base font-medium text-[#000000]"
              >
                Nothing to pay now ({done.length})
                {toPay.length > 0 && (
                  <ChevronDown
                    className={`h-5 w-5 transition-transform ${showDone ? "rotate-180" : ""}`}
                  />
                )}
              </button>
              <Collapse open={showDone || toPay.length === 0}>
                <ul className={listClass}>{done.map(row)}</ul>
              </Collapse>
            </section>
          )}
        </>
      )}

      {dialog?.kind === "add" && (
        <AddHelpersDialog
          householdId={household.id}
          vendors={helpers.map((h) => h.vendor)}
          startWith={dialog.startWith}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "details" && (
        <HelperDetails
          view={open}
          members={members}
          meId={profile.id}
          onPay={() => setDialog({ kind: "pay", id: open.vendor.id })}
          onGiveEarly={() => setDialog({ kind: "early", id: open.vendor.id })}
          onEdit={() => setDialog({ kind: "edit", id: open.vendor.id })}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {open && (dialog?.kind === "pay" || dialog?.kind === "early") && (
        <PayDialog
          view={open}
          mode={dialog.kind === "early" ? "early" : "full"}
          profile={profile}
          household={household}
          jars={jars}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "edit" && (
        <EditHelperDialog
          view={open}
          onDelete={() => setDialog({ kind: "delete", id: open.vendor.id })}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {open && dialog?.kind === "delete" && (
        <DeleteHelperDialog
          view={open}
          onClose={close}
          onConfirm={() => {
            onDeleteHelper(open.vendor);
            close();
          }}
        />
      )}
    </div>
  );
}
