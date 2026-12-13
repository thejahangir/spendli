"use client";

import { useState } from "react";
import { Home, Users, LogOut, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OnboardingScreen({
  userName,
  onHouseholdReady,
  onSignOut,
}: {
  userName: string;
  onHouseholdReady: () => void;
  onSignOut: () => void;
}) {
  const [selectedFlow, setSelectedFlow] = useState<"create" | "join" | null>(
    null
  );
  const [familyName, setFamilyName] = useState("");
  const [monthlyBudget, setMonthlyBudget] = useState("40000");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateHome(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!familyName.trim()) {
      setError("Please enter a name for your family home.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc(
        "create_household_with_defaults",
        {
          household_name: familyName.trim(),
          budget_limit: Math.max(0, Number(monthlyBudget) || 35000),
        }
      );

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      onHouseholdReady();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create home.");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinHome(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanCode = inviteCode.trim().toUpperCase();
    if (cleanCode.length !== 6) {
      setError("Please enter the 6-character code shared by your family.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("join_household_by_code", {
        code: cleanCode,
      });

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      onHouseholdReady();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join home.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F8F9FA] px-5 py-10 text-[#000000]">
      <div className="w-full max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-[#390099]">
              Welcome to Spendli
            </p>
            <h1 className="text-2xl font-medium text-[#000000]">
              Hi {userName || "there"}!
            </h1>
          </div>
          <Button variant="outline" size="sm" onClick={onSignOut}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>

        <p className="mb-6 text-base font-normal text-[#000000]/80">
          Choose how you want to set up your family expense home:
        </p>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Card 1: Create a New Family Home */}
          <Card
            className={`border transition-all ${
              selectedFlow === "create"
                ? "border-[#390099] ring-2 ring-[#390099]/15"
                : "border-[#E5E7EB]"
            }`}
          >
            <CardHeader>
              <button
                type="button"
                onClick={() => {
                  setSelectedFlow("create");
                  setError(null);
                }}
                className="flex min-h-[52px] w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#390099] text-[#FFFFFF]">
                    <Home className="h-6 w-6" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-medium">
                      Create a New Family Home
                    </CardTitle>
                    <p className="mt-0.5 text-sm font-normal text-[#000000]/70">
                      Start fresh and invite family
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0 text-[#390099]" />
              </button>
            </CardHeader>

            {selectedFlow === "create" && (
              <CardContent>
                <form onSubmit={handleCreateHome} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="familyName">Family Home Name</Label>
                    <Input
                      id="familyName"
                      placeholder="e.g. Sharma Family"
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="monthlyBudget">
                      Monthly Budget (₹)
                    </Label>
                    <Input
                      id="monthlyBudget"
                      type="number"
                      inputMode="numeric"
                      placeholder="40000"
                      value={monthlyBudget}
                      onChange={(e) => setMonthlyBudget(e.target.value)}
                      required
                    />
                  </div>

                  {error && (
                    <p className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                      {error}
                    </p>
                  )}

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={loading}
                  >
                    {loading ? "Setting up your home..." : "Create Family Home"}
                  </Button>
                </form>
              </CardContent>
            )}
          </Card>

          {/* Card 2: Join Existing Home with 6-Digit Code */}
          <Card
            className={`border transition-all ${
              selectedFlow === "join"
                ? "border-[#9e0059] ring-2 ring-[#9e0059]/15"
                : "border-[#E5E7EB]"
            }`}
          >
            <CardHeader>
              <button
                type="button"
                onClick={() => {
                  setSelectedFlow("join");
                  setError(null);
                }}
                className="flex min-h-[52px] w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#9e0059] text-[#FFFFFF]">
                    <Users className="h-6 w-6" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-medium">
                      Join Existing Home
                    </CardTitle>
                    <p className="mt-0.5 text-sm font-normal text-[#000000]/70">
                      Use your 6-digit family code
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 shrink-0 text-[#9e0059]" />
              </button>
            </CardHeader>

            {selectedFlow === "join" && (
              <CardContent>
                <form onSubmit={handleJoinHome} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="inviteCode">6-Digit Family Code</Label>
                    <Input
                      id="inviteCode"
                      placeholder="ABC123"
                      maxLength={6}
                      value={inviteCode}
                      onChange={(e) =>
                        setInviteCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                        )
                      }
                      className="text-center text-2xl font-medium tracking-[0.25em] uppercase"
                      required
                    />
                  </div>

                  {error && (
                    <p className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                      {error}
                    </p>
                  )}

                  <Button
                    type="submit"
                    variant="green"
                    size="lg"
                    className="w-full"
                    disabled={loading}
                  >
                    {loading ? "Joining home..." : "Join Family Home"}
                  </Button>
                </form>
              </CardContent>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
