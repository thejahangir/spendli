"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock, Mail, Phone, User, AlertCircle } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthScreen({ onAuthSuccess }: { onAuthSuccess: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [emailFieldReady, setEmailFieldReady] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!configured) {
      setError(
        "Supabase is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local."
      );
      return;
    }

    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === "signup") {
        const cleanDigits = phoneNumber.replace(/\D/g, "");
        if (cleanDigits.length < 10) {
          setError("Please enter a valid 10-digit WhatsApp phone number.");
          setLoading(false);
          return;
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name:
                fullName.trim() || email.split("@")[0] || "Family Member",
              phone_number: phoneNumber.trim(),
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (data.session) {
          onAuthSuccess();
        } else {
          setInfoMessage(
            "Account created! Check your email inbox to confirm, then sign in below."
          );
          setMode("signin");
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(signInError.message);
          return;
        }

        onAuthSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F8F9FA] px-5 py-10 text-[#000000]">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-spendli.png"
            alt="Spendli"
            className="mx-auto mb-1 h-auto w-[150px] object-contain mix-blend-multiply"
          />
          <p className="text-sm font-normal text-[#000000]/75">
            Simple household expenses for the whole family
          </p>
        </div>

        {!configured && (
          <div className="mb-5 rounded-2xl border border-[#ff0054]/40 bg-[#FFFFFF] p-4 text-[#000000] shadow-sm">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#ff0054]" />
              <div className="text-sm leading-relaxed text-[#000000]">
                <p className="font-medium">Setup Needed</p>
                <p className="mt-1 font-normal text-[#000000]/80">
                  Add your Supabase URL and Anon Key to{" "}
                  <code className="rounded border bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-xs">
                    .env.local
                  </code>{" "}
                  and run the SQL migrations in{" "}
                  <code className="rounded border bg-[#F8F9FA] px-1.5 py-0.5 font-mono text-xs">
                    supabase/migrations
                  </code>
                  .
                </p>
              </div>
            </div>
          </div>
        )}

        <Card className="border-[#DFE3E8] bg-[#FFFFFF]">
          <CardHeader className="pb-4">
            <CardTitle className="text-center text-xl font-medium">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              {mode === "signup" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">Your Name</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#390099]" />
                      <Input
                        id="fullName"
                        type="text"
                        placeholder="e.g. Sunita"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="pl-11"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phoneNumber">WhatsApp Phone Number</Label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#9e0059]" />
                      <Input
                        id="phoneNumber"
                        type="tel"
                        inputMode="tel"
                        placeholder="e.g. +91 98765 43210"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="pl-11"
                        required
                      />
                    </div>
                    <p className="text-xs font-normal text-[#000000]">
                      Lets family send quick expense nudges on WhatsApp
                    </p>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#390099]" />
                  <Input
                    id="email"
                    name="spendli-email"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    readOnly={!emailFieldReady}
                    placeholder="Enter your email id"
                    value={email}
                    onFocus={() => setEmailFieldReady(true)}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-11"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#390099]" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-11 pr-12"
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-[#000000]/55 hover:bg-[#F8F9FA] hover:text-[#000000]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                  {error}
                </div>
              )}

              {infoMessage && (
                <div className="rounded-xl border border-[#9e0059]/30 bg-[#9e0059]/5 p-3 text-sm font-medium text-[#9e0059]">
                  {infoMessage}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                {loading
                  ? "Please wait..."
                  : mode === "signin"
                  ? "Sign In"
                  : "Create Account"}
              </Button>
            </form>

            <div className="mt-5 border-t border-[#E5E7EB] pt-4 text-center">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setMode(mode === "signin" ? "signup" : "signin");
                  setError(null);
                  setInfoMessage(null);
                }}
              >
                {mode === "signin"
                  ? "New to Spendli? Create Account"
                  : "Already have an account? Sign In"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
