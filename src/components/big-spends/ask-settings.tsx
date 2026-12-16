"use client";

import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import {
  SaveProblem,
  SaveStatus,
  useAutoSave,
} from "@/components/family/auto-save";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { askLimit, FIRST_LIMIT } from "@/lib/big-spends";
import { saveHome } from "@/lib/family-actions";
import type { Household } from "@/types/database";

/** On the Family page. Not shown until migration 022 has been run. */
export function AskSettings({
  household,
  onRefresh,
}: {
  household: Household;
  onRefresh: () => Promise<void>;
}) {
  const limit = askLimit(household);
  const field = useAutoSave({
    current: String(limit ?? ""),
    check: (text) => (Number(text) > 0 ? null : "Please enter an amount."),
    work: (text) => saveHome(household, "ask_above", Number(text)),
    onRefresh,
  });
  const { saving, error, save } = useSaving(
    "Not saved. Check your internet and try again."
  );

  async function turn(on: boolean) {
    field.reset();
    await save(() => saveHome(household, "ask_above", on ? FIRST_LIMIT : null));
    await onRefresh();
  }

  if (household.ask_above === undefined) return null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 pb-2 sm:pb-2">
        <CardTitle>Ask before a big spend</CardTitle>
        <Switch
          aria-label="Ask before a big spend"
          checked={limit !== null}
          disabled={saving || field.saving}
          onPointerDown={field.skipBlur}
          onCheckedChange={(on) => void turn(on)}
        />
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-[#000000]/75">
          Ask your family before you buy something big. They answer Yes or
          Let&apos;s talk. Spendli never stops anyone from adding a spend.
        </p>
        {limit !== null && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="ask-above">
                Ask when it costs this much or more
              </Label>
              <SaveStatus status={field.status} />
            </div>
            <fieldset disabled={field.saving} {...field.around}>
              <AmountInput
                id="ask-above"
                value={field.value}
                onChange={field.change}
              />
            </fieldset>
            <SaveProblem error={field.error} retry={field.retry} />
          </div>
        )}
        <ErrorNote text={error} />
      </CardContent>
    </Card>
  );
}
