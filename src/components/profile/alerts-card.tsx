"use client";

import { useState } from "react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";
import { SelectMenu } from "@/components/ui/select-menu";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  ALERT_KINDS,
  testThisPhone,
  type AlertKind,
} from "@/lib/native-notify";
import { isMissingColumn, saveProfile } from "@/lib/profile-actions";
import { usePhoneAlerts } from "@/lib/use-phone-alerts";
import type { Household, Profile } from "@/types/database";

const NOT_SAVED = "Not saved. Check your internet and try again.";

/** Why no alert can come, and what to do about it */
export const PROBLEMS: Record<string, string> = {
  "not-allowed": "Allow notifications for Spendli in your phone settings.",
  "no-keys":
    "Phone alerts are not set up in Spendli yet. Please tell us. (Keys missing)",
  "no-service":
    "Your phone could not turn on alerts. On an iPhone, add Spendli to the Home Screen and open it from there. On Android, use Chrome and not a private window.",
  "not-saved":
    "This phone could not be saved. Check your internet and try again.",
  gone: "Please turn alerts off and on again, then try once more.",
  refused:
    "Alerts are not set up right in Spendli. Please tell us. (Keys do not fit)",
  failed: "The alert could not be sent. Check your internet and try again.",
};

const timeLabel = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${
    hour < 12 ? "AM" : "PM"
  }`;
};
// Every half hour from 7 in the morning until 10 at night
const TIMES = Array.from({ length: 31 }, (_, i) => {
  const minutes = 7 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${
    minutes % 60 ? "30" : "00"
  }`;
});

interface AlertsCardProps {
  profile: Profile;
  household: Household;
  onRefresh: () => Promise<void>;
}

/** Everything here is saved as soon as it is tapped. */
export function AlertsCard({ profile, household, onRefresh }: AlertsCardProps) {
  const { state, turnOn, turnOff } = usePhoneAlerts(profile.id, household.id);
  const [switching, setSwitching] = useState(false);
  const [tested, setTested] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const { saving, error, save } = useSaving(NOT_SAVED);
  // Shows the new choice right away, until the saved one is loaded
  const [choice, setChoice] = useState<string[] | null>(null);
  const off = choice ?? profile.alerts_off ?? [];

  async function switchPhone(on: boolean) {
    setSwitching(true);
    setTested(null);
    const problem = on ? await turnOn() : await turnOff();
    if (problem && problem !== "not-allowed") {
      setTested({ ok: false, text: PROBLEMS[problem] });
    }
    setSwitching(false);
  }

  async function test() {
    setSwitching(true);
    setTested(null);
    const problem = await testThisPhone(household.id);
    setTested(
      problem
        ? { ok: false, text: PROBLEMS[problem] ?? PROBLEMS.failed }
        : {
            ok: true,
            text: "Sent. If you do not see it in a minute, check that notifications and sound are on for Spendli or Chrome in your phone settings.",
          }
    );
    setSwitching(false);
  }

  async function switchKind(kind: AlertKind, on: boolean) {
    const next = on ? off.filter((k) => k !== kind) : [...off, kind];
    setChoice(next);
    if (await save(() => saveProfile(profile.id, { alerts_off: next }))) {
      await onRefresh();
    }
    setChoice(null);
  }

  return (
    <Card>
      <CardHeader className="pb-2 sm:pb-2">
        <CardTitle>Alerts</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="min-w-0 text-sm text-[#000000]">
              <span className="block font-medium">Alerts on this phone</span>
              <span className="block text-xs text-[#000000]/75">
                {state === "unsupported"
                  ? "This browser cannot show alerts. On an iPhone, add Spendli to the Home Screen first."
                  : state === "blocked"
                    ? "Blocked. Allow notifications for Spendli in your phone settings."
                    : "When your family adds something, or a bill is due"}
              </span>
            </span>
            <Switch
              aria-label="Alerts on this phone"
              checked={state === "on"}
              disabled={
                switching ||
                ["unknown", "unsupported", "blocked"].includes(state)
              }
              onCheckedChange={switchPhone}
            />
          </div>
          <Collapse open={state === "on"}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={switching}
              onClick={test}
              className="mt-1"
            >
              {switching ? "Please wait..." : "Send a test alert"}
            </Button>
          </Collapse>
          {tested?.ok && (
            <p role="status" className="mt-2 text-sm text-[#008000]">
              {tested.text}
            </p>
          )}
          {tested && !tested.ok && (
            <div className="mt-3">
              <ErrorNote text={tested.text} />
            </div>
          )}
          {profile.alerts_off && (
            <Collapse open={state === "on"}>
              <div className="mt-2 border-t border-dashed border-[#DFE3E8] pt-3">
                <p className="text-xs text-[#000000]/75">
                  Send me alerts about
                </p>
                {ALERT_KINDS.map(({ kind, label }) => (
                  <label
                    key={kind}
                    className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 text-sm text-[#000000]"
                  >
                    {label}
                    <Switch
                      aria-label={label}
                      checked={!off.includes(kind)}
                      disabled={saving}
                      onCheckedChange={(on) => switchKind(kind, on)}
                    />
                  </label>
                ))}
              </div>
            </Collapse>
          )}
          <ErrorNote text={error} />
        </div>
        <SundayTime profile={profile} onRefresh={onRefresh} />
      </CardContent>
    </Card>
  );
}

function SundayTime({
  profile,
  onRefresh,
}: Pick<AlertsCardProps, "profile" | "onRefresh">) {
  const { error, save } = useSaving(NOT_SAVED);
  const [choice, setChoice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const storeKey = `spendli_sunday_brief_time_${profile.id}`;
  const time =
    choice ??
    (profile.sunday_brief_time?.slice(0, 5) ||
      window.localStorage.getItem(storeKey) ||
      "17:00");
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();

  async function change(next: string) {
    setChoice(next);
    setSaved(false);
    const ok = await save(async () => {
      try {
        await saveProfile(profile.id, { sunday_brief_time: next });
      } catch (problem) {
        // Then it is only kept on this phone
        if (!isMissingColumn(problem)) throw problem;
      }
      window.localStorage.setItem(storeKey, next);
    });
    if (ok) {
      setSaved(true);
      await onRefresh();
    }
    setChoice(null);
  }

  return (
    <div className="space-y-1.5 border-t border-dashed border-[#DFE3E8] pt-4">
      <p className="text-sm font-medium text-[#000000]">
        Show my Sunday summary from
      </p>
      <SelectMenu
        ariaLabel="Show my Sunday summary from"
        value={time}
        options={times.map((value) => ({ value, label: timeLabel(value) }))}
        onChange={change}
      />
      <p aria-live="polite" className="text-xs text-[#000000]/75">
        {saved
          ? `Saved. You will see it from ${timeLabel(time)} on Sundays.`
          : "A short look at your family's week, on the Home page."}
      </p>
      <ErrorNote text={error} />
    </div>
  );
}
