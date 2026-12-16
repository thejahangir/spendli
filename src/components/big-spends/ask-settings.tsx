"use client";

import { useState, type FormEvent } from "react";
import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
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
  // Null while nothing is typed, so a change from another phone shows up
  const [typed, setTyped] = useState<string | null>(null);
  const { saving, error, setError, save } = useSaving(
    "Not saved. Check your internet and try again."
  );
  const value = typed ?? String(limit ?? "");

  async function change(next: number | null) {
    const saved = await save(() => saveHome(household, "ask_above", next));
    await onRefresh();
    if (saved) setTyped(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!(Number(value) > 0)) return setError("Please enter an amount.");
    void change(Number(value));
  }

  if (household.ask_above === undefined) return null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 pb-2 sm:pb-2">
        <CardTitle>Ask before a big spend</CardTitle>
        <Switch
          aria-label="Ask before a big spend"
          checked={limit !== null}
          disabled={saving}
          onCheckedChange={(on) => void change(on ? FIRST_LIMIT : null)}
        />
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-[#000000]/75">
          Ask your family before you buy something big. They answer Yes or
          Let&apos;s talk. Spendli never stops anyone from adding a spend.
        </p>
        {limit !== null && (
          <form noValidate onSubmit={submit} className="space-y-1.5">
            <Label htmlFor="ask-above">
              Ask when it costs this much or more
            </Label>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <AmountInput
                  id="ask-above"
                  value={value}
                  onChange={(next) => {
                    setTyped(next);
                    setError(null);
                  }}
                />
              </div>
              <Button
                type="submit"
                aria-label="Save the amount"
                disabled={saving || Number(value) === limit}
                className="px-4"
              >
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </form>
        )}
        <ErrorNote text={error} />
      </CardContent>
    </Card>
  );
}
