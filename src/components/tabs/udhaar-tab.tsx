"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Store,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Pill } from "@/components/budgets/parts";
import { UdhaarDetails } from "@/components/udhaar/udhaar-details";
import { UdhaarForm } from "@/components/udhaar/udhaar-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";
import { PageTitle } from "@/components/ui/page-title";
import { formatExactAmount } from "@/lib/add-spend-helpers";
import { balanceOf, dueLine, isUdhaarLate, sortUdhaar } from "@/lib/udhaar";
import type {
  BudgetJar,
  Household,
  Profile,
  UdhaarKind,
  UdhaarPerson,
} from "@/types/database";

interface UdhaarTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  people: UdhaarPerson[];
  /** not-set-up: migration 023 has not been run in Supabase yet */
  problem: "not-set-up" | "not-loaded" | null;
  onDeletePerson: (person: UdhaarPerson) => void;
  onRefresh: () => Promise<void>;
}

type OpenDialog =
  | { view: "details"; id: string }
  | { view: "form"; id: string | null; kind: UdhaarKind };

function PersonRow({
  person,
  onOpen,
}: {
  person: UdhaarPerson;
  onOpen: () => void;
}) {
  const Icon = person.kind === "shop" ? Store : UserRound;
  const balance = balanceOf(person);
  const isLate = isUdhaarLate(person);
  return (
    <li className="rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-medium text-[#000000]">
              {person.name}
            </span>
            {balance !== 0 && (
              <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                {formatExactAmount(Math.abs(balance))}
              </span>
            )}
          </span>
          <span
            className={`flex items-center gap-1 text-xs ${
              isLate ? "font-medium text-[#ff0054]" : "text-[#000000]/75"
            }`}
          >
            {isLate && <TriangleAlert className="h-3.5 w-3.5 shrink-0" />}
            {dueLine(person)}
          </span>
        </span>
        <ChevronRight
          aria-hidden
          className="h-4 w-4 shrink-0 text-[#000000]/65"
        />
      </button>
    </li>
  );
}

export function UdhaarTab({
  profile,
  household,
  members,
  jars,
  people,
  problem,
  onDeletePerson,
  onRefresh,
}: UdhaarTabProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const close = () => setDialog(null);

  const sorted = sortUdhaar(people);
  const toGet = sorted.filter((p) => balanceOf(p) > 0);
  const toGive = sorted.filter((p) => balanceOf(p) < 0);
  const settled = sorted.filter((p) => balanceOf(p) === 0);
  const sum = (list: UdhaarPerson[]) =>
    list.reduce((total, p) => total + Math.abs(balanceOf(p)), 0);
  const open = people.find((p) => p.id === dialog?.id) ?? null;

  const add = (kind: UdhaarKind) =>
    setDialog({ view: "form", id: null, kind });
  const rows = (list: UdhaarPerson[]) => (
    <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3">
      {list.map((person) => (
        <PersonRow
          key={person.id}
          person={person}
          onOpen={() => setDialog({ view: "details", id: person.id })}
        />
      ))}
    </ul>
  );

  return (
    <div className="space-y-5">
      <PageTitle
        title="Udhaar"
        detail="Money you gave or took, and what you owe a shop"
      />

      {problem && (
        <p
          role="status"
          className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]"
        >
          {problem === "not-loaded"
            ? "Could not load your udhaar. Check your internet and open Spendli again."
            : "This page is being updated. It will work a little later."}
        </p>
      )}

      {!problem && people.length === 0 && (
        <Card>
          <CardContent className="space-y-4 px-4 pb-5 pt-5 sm:px-6 sm:pt-5">
            <div>
              <h2 className="text-base font-medium text-[#000000]">
                Never forget who has to pay whom
              </h2>
              <p className="text-sm text-[#000000]/75">
                Write it down once. Add part payments, and send a kind reminder
                on WhatsApp. Everyone in your family sees this page.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Pill active={false} onClick={() => add("gave")}>
                I gave money
              </Pill>
              <Pill active={false} onClick={() => add("got")}>
                I got money
              </Pill>
              <Pill active={false} onClick={() => add("credit")}>
                Shop khata, pay later
              </Pill>
            </div>
          </CardContent>
        </Card>
      )}

      {people.length > 0 && (
        <>
          <Card>
            <CardContent className="space-y-3 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-[#000000]">You will get</p>
                  <p className="break-words text-2xl font-medium tabular-nums text-[#008000]">
                    {formatExactAmount(sum(toGet))}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-[#000000]">You have to give</p>
                  <p className="break-words text-2xl font-medium tabular-nums text-[#9e0059]">
                    {formatExactAmount(sum(toGive))}
                  </p>
                </div>
              </div>
              {!problem && (
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  onClick={() => add("gave")}
                >
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              )}
            </CardContent>
          </Card>

          {toGet.length > 0 && (
            <section aria-label="You will get" className="space-y-2.5">
              <h3 className="text-base font-medium text-[#000000]">
                You will get
              </h3>
              {rows(toGet)}
            </section>
          )}
          {toGive.length > 0 && (
            <section aria-label="You have to give" className="space-y-2.5">
              <h3 className="text-base font-medium text-[#000000]">
                You have to give
              </h3>
              {rows(toGive)}
            </section>
          )}
          {settled.length > 0 && (
            <section aria-label="Settled" className="space-y-2.5">
              <button
                type="button"
                aria-expanded={showSettled}
                onClick={() => setShowSettled((now) => !now)}
                className="flex min-h-[44px] w-full items-center justify-between text-left text-base font-medium text-[#000000]"
              >
                Settled ({settled.length})
                <ChevronDown
                  className={`h-5 w-5 transition-transform ${showSettled ? "rotate-180" : ""}`}
                />
              </button>
              <Collapse open={showSettled}>{rows(settled)}</Collapse>
            </section>
          )}
        </>
      )}

      {dialog?.view === "form" && (dialog.id === null || open) && (
        <UdhaarForm
          profile={profile}
          household={household}
          jars={jars}
          people={people}
          person={open}
          startWith={dialog.kind}
          onClose={() =>
            setDialog(open ? { view: "details", id: open.id } : null)
          }
          onRefresh={onRefresh}
        />
      )}
      {dialog?.view === "details" && open && (
        <UdhaarDetails
          person={open}
          members={members}
          meId={profile.id}
          onAdd={(kind) => setDialog({ view: "form", id: open.id, kind })}
          onDelete={() => {
            onDeletePerson(open);
            close();
          }}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
