"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronRight, Clock, Home, LogOut, MessageCircle, Users } from "lucide-react";
import { AmountInput, ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cleanCode, forgetJoinCode, readJoinCode } from "@/lib/family";
import {
  askToJoin,
  getMyRequest,
  takeBackRequest,
} from "@/lib/family-actions";
import { createClient } from "@/lib/supabase/client";
import { buildWhatsAppUrl } from "@/lib/utils";
import type { JoinRequest } from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

const CHECK_EVERY_MS = 6000;

interface OnboardingScreenProps {
  userId: string;
  userName: string;
  onHouseholdReady: () => Promise<void>;
  onSignOut: () => void;
}

/** For people without a family: start one, or ask to join one. */
export function OnboardingScreen({
  userId,
  userName,
  onHouseholdReady,
  onSignOut,
}: OnboardingScreenProps) {
  const [request, setRequest] = useState<JoinRequest | null>(null);
  const [checked, setChecked] = useState(false);
  const [gone, setGone] = useState(false);

  const check = useCallback(async () => {
    try {
      setRequest(await getMyRequest(userId));
      setGone(false);
    } catch {
      // Weak internet: keep what is on screen, the next check comes soon
    } finally {
      setChecked(true);
    }
  }, [userId]);

  useEffect(() => {
    check();
  }, [check]);

  const waiting = request?.status === "waiting";

  // The request disappears when a family head says yes
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      try {
        const now = await getMyRequest(userId);
        // After a yes, loading again opens the family and leaves this page
        if (!now) await onHouseholdReady();
        setRequest(now);
        setGone(!now);
      } catch {
        // Tried again at the next check
      }
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [waiting, userId, onHouseholdReady]);

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F8F9FA] px-5 py-10 text-[#000000]">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#390099]">
              Welcome to Spendli
            </p>
            <h1 className="break-words text-2xl font-medium text-[#000000]">
              Hi {userName || "there"}!
            </h1>
          </div>
          <Button variant="outline" size="sm" onClick={onSignOut}>
            <LogOut className="h-4 w-4" />
            Log Out
          </Button>
        </div>

        {!checked ? (
          <p role="status" className="text-sm text-[#000000]">
            Opening...
          </p>
        ) : waiting ? (
          <Waiting
            request={request}
            userId={userId}
            onTakenBack={() => setRequest(null)}
          />
        ) : (
          <Choose
            notice={
              request
                ? `${request.household_name} did not let you in. If this was a mistake, talk to them and ask again.`
                : gone
                  ? "Your request is not there any more. Ask your family for their new code and try again."
                  : null
            }
            onAsked={check}
            onHouseholdReady={onHouseholdReady}
          />
        )}
      </div>
    </div>
  );
}

function Waiting({
  request,
  userId,
  onTakenBack,
}: {
  request: JoinRequest;
  userId: string;
  onTakenBack: () => void;
}) {
  const { saving, error, save } = useSaving(
    "Could not do this. Check your internet and try again."
  );
  return (
    <Card>
      <CardContent className="space-y-4 pt-6 text-center sm:pt-6">
        <Clock className="mx-auto h-8 w-8 text-[#390099]" />
        <div role="status" className="space-y-1">
          <h2 className="text-lg font-medium text-[#000000]">
            Waiting for {request.household_name}
          </h2>
          <p className="text-sm text-[#000000]/75">
            A family head has to say yes. Tell them to open Spendli. This page
            opens your family by itself after that.
          </p>
        </div>
        <a
          href={buildWhatsAppUrl(
            `I asked to join ${request.household_name} on Spendli. Please open Spendli, go to Family and tap Allow.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#390099] px-6 text-base font-medium text-[#FFFFFF] shadow-sm hover:bg-[#2a0073]"
        >
          <MessageCircle className="h-5 w-5" />
          Tell them on WhatsApp
        </a>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            if (await save(() => takeBackRequest(userId))) onTakenBack();
          }}
          className="min-h-[44px] w-full text-sm font-medium text-[#390099]"
        >
          {saving ? "Please wait..." : "Do not wait any more"}
        </button>
        <ErrorNote text={error} />
      </CardContent>
    </Card>
  );
}

function Choose({
  notice,
  onAsked,
  onHouseholdReady,
}: {
  notice: string | null;
  onAsked: () => Promise<void>;
  onHouseholdReady: () => Promise<void>;
}) {
  // From an invite link, kept while the person made an account
  const [code, setCode] = useState(() => readJoinCode() ?? "");
  const [invited] = useState(Boolean(code));
  const [flow, setFlow] = useState<"join" | "create" | null>(
    invited ? "join" : null
  );
  const [familyName, setFamilyName] = useState("");
  const [budget, setBudget] = useState("");
  const { saving, error, setError, save } = useSaving(
    "That did not work. Check your internet and try again."
  );

  async function join(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      setError("The family code has 6 letters and numbers.");
      return;
    }
    let joined = false;
    const ok = await save(async () => {
      joined = (await askToJoin(code)) === "joined";
    });
    if (!ok) return;
    forgetJoinCode();
    await (joined ? onHouseholdReady() : onAsked());
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!familyName.trim()) {
      setError("Please enter a name for your family.");
      return;
    }
    if (!(Number(budget) > 0)) {
      setError("Please enter a budget. A rough amount is fine.");
      return;
    }
    const ok = await save(async () => {
      const { error: problem } = await createClient().rpc(
        "create_household_with_defaults",
        { household_name: familyName.trim(), budget_limit: Number(budget) }
      );
      if (problem) throw new Error(problem.message);
    });
    if (!ok) return;
    forgetJoinCode();
    await onHouseholdReady();
  }

  const choice = (
    id: "join" | "create",
    Icon: typeof Home,
    title: string,
    detail: string
  ) => (
    <button
      type="button"
      aria-expanded={flow === id}
      onClick={() => {
        setFlow(flow === id ? null : id);
        setError(null);
      }}
      className="flex min-h-[72px] w-full items-center gap-3.5 px-5 py-3 text-left"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#390099] text-[#FFFFFF]">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-[#000000]">
          {title}
        </span>
        <span className="block text-sm text-[#000000]/75">{detail}</span>
      </span>
      <ChevronRight
        aria-hidden
        className={`h-5 w-5 shrink-0 text-[#390099] transition-transform ${
          flow === id ? "rotate-90" : ""
        }`}
      />
    </button>
  );

  return (
    <div className="space-y-4">
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] p-3 text-sm text-[#000000]"
        >
          {notice}
        </p>
      )}
      <Card>
        {choice(
          "join",
          Users,
          "Join my family",
          invited ? "You have an invite" : "Use the family code they sent you"
        )}
        <Collapse open={flow === "join"}>
          <CardContent>
            <form noValidate onSubmit={join} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="inviteCode">Family code</Label>
                <Input
                  id="inviteCode"
                  placeholder="ABC234"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={code}
                  onChange={(e) => {
                    setCode(cleanCode(e.target.value));
                    setError(null);
                  }}
                  className="text-center text-2xl font-medium uppercase tracking-[0.2em]"
                />
                <p className="text-xs text-[#000000]/75">
                  6 letters and numbers. Your family finds it under Family,
                  Invite.
                </p>
              </div>
              <ErrorNote text={error} />
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={saving}
              >
                {saving ? "Asking..." : "Ask to Join"}
              </Button>
            </form>
          </CardContent>
        </Collapse>
      </Card>
      <Card>
        {choice("create", Home, "Start a new family", "Invite the others later")}
        <Collapse open={flow === "create"}>
          <CardContent>
            <form noValidate onSubmit={create} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="familyName">Family name</Label>
                <Input
                  id="familyName"
                  autoComplete="off"
                  maxLength={60}
                  placeholder="e.g. Sharma Family"
                  value={familyName}
                  onChange={(e) => {
                    setFamilyName(e.target.value);
                    setError(null);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="monthlyBudget">
                  About how much do you spend in a month?
                </Label>
                <AmountInput
                  id="monthlyBudget"
                  value={budget}
                  onChange={(value) => {
                    setBudget(value);
                    setError(null);
                  }}
                />
                <p className="text-xs text-[#000000]/75">
                  You can change this later.
                </p>
              </div>
              <ErrorNote text={error} />
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={saving}
              >
                {saving ? "Starting..." : "Start Family"}
              </Button>
            </form>
          </CardContent>
        </Collapse>
      </Card>
    </div>
  );
}
