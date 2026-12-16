"use client";

import { useEffect, useState } from "react";
import { ChevronRight, CircleCheck, PartyPopper, X } from "lucide-react";
import type { AppTabId } from "@/components/tabs/home-tab";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { usePhoneAlerts } from "@/lib/use-phone-alerts";

const NEW_FOR_DAYS = 30;
export const budgetsSeenKey = (householdId: string) =>
  `spendli_budgets_seen_${householdId}`;

interface FirstStepsCardProps {
  profileId: string;
  household: { id: string; created_at: string };
  hasSpend: boolean;
  hasFamily: boolean;
  onNavigateTab: (tab: AppTabId) => void;
}

/** Shows a new family what to do first. Gone when all is done, or closed. */
export function FirstStepsCard({
  profileId,
  household,
  hasSpend,
  hasFamily,
  onNavigateTab,
}: FirstStepsCardProps) {
  const { state: alerts, turnOn } = usePhoneAlerts(profileId, household.id);
  const closedKey = `spendli_first_steps_closed_${household.id}`;
  // Closed until this phone is asked, so it does not flash by
  const [closed, setClosed] = useState(true);
  const [budgetsSeen, setBudgetsSeen] = useState(false);

  useEffect(() => {
    const age = Date.now() - new Date(household.created_at).getTime();
    setClosed(
      age > NEW_FOR_DAYS * 86_400_000 ||
        window.localStorage.getItem(closedKey) !== null
    );
    setBudgetsSeen(
      window.localStorage.getItem(budgetsSeenKey(household.id)) !== null
    );
  }, [closedKey, household.created_at, household.id]);

  async function turnOnAlerts() {
    // My Profile says what is wrong, and how to put it right
    if (alerts === "blocked" || (await turnOn())) onNavigateTab("profile");
  }

  const steps = [
    {
      title: "Add your first spend",
      detail: "Even a small one, like milk",
      done: hasSpend,
      open: () => onNavigateTab("add"),
    },
    {
      title: "Check your budgets",
      detail: "We made a few. Change them to fit your home",
      done: budgetsSeen,
      open: () => onNavigateTab("jars"),
    },
    {
      title: "Invite your family",
      detail: "Send a link on WhatsApp",
      done: hasFamily,
      open: () => onNavigateTab("family"),
    },
    // An iPhone can only do this once Spendli is installed
    ...(alerts === "unsupported"
      ? []
      : [
          {
            title: "Turn on alerts",
            detail: "Know when a bill is due",
            done: alerts === "on",
            open: () => void turnOnAlerts(),
          },
        ]),
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;

  if (closed || alerts === "unknown") return null;

  function close() {
    window.localStorage.setItem(closedKey, "1");
    setClosed(true);
  }

  return (
    <Card tint="purple">
      <CardContent className="pt-4 sm:pt-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 text-base font-medium text-[#000000]">
              {allDone && (
                <PartyPopper className="h-5 w-5 shrink-0 text-[#9e0059]" />
              )}
              {allDone ? "You are all set" : "First steps"}
            </h3>
            <p className="text-sm text-[#000000]/75">
              {allDone
                ? "Spendli is ready for your family."
                : `${doneCount} of ${steps.length} done`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close first steps"
            onClick={close}
            className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000] hover:bg-[#F8F9FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <Progress
          value={(doneCount / steps.length) * 100}
          indicatorColor={allDone ? "#008000" : "#9e0059"}
          className="mt-2"
        />
        {!allDone && (
          <ul className="mt-2 grid sm:grid-cols-2 sm:gap-x-6">
            {steps.map((step, index) => (
              <li key={step.title}>
                <button
                  type="button"
                  disabled={step.done}
                  onClick={step.open}
                  className="-mx-2 flex min-h-[52px] w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors enabled:hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
                >
                  {step.done ? (
                    <CircleCheck
                      aria-label="Done"
                      className="h-7 w-7 shrink-0 text-[#008000]"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#390099]/10 text-sm font-medium text-[#390099]"
                    >
                      {index + 1}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-sm font-medium text-[#000000] ${
                        step.done ? "line-through opacity-60" : ""
                      }`}
                    >
                      {step.title}
                    </span>
                    {!step.done && (
                      <span className="block text-xs text-[#000000]/75">
                        {step.detail}
                      </span>
                    )}
                  </span>
                  {!step.done && (
                    <ChevronRight
                      aria-hidden
                      className="h-4 w-4 shrink-0 text-[#000000]/45"
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
