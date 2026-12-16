"use client";

import { useEffect, useState } from "react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { CheckEmail, type SentEmail } from "@/components/auth/check-email";
import { ForgotForm } from "@/components/auth/forgot-form";
import { LoginForm } from "@/components/auth/login-form";
import { SignupForm, type NewAccount } from "@/components/auth/signup-form";
import { Collapse } from "@/components/ui/collapse";
import { readJoinCode } from "@/lib/family";
import {
  forgetLastLogin,
  readLastLogin,
  type LastLogin,
} from "@/lib/last-login";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type View = "login" | "signup" | "forgot" | "sent";

const TABS = [
  { view: "login", label: "Log In" },
  { view: "signup", label: "Create Account" },
] as const;

interface AuthScreenProps {
  onAuthSuccess: () => void;
  /** The link in the "Forgot password" email did not work */
  resetFailed?: boolean;
  /** Just now, from My Profile */
  accountDeleted?: boolean;
}

export function AuthScreen({
  onAuthSuccess,
  resetFailed,
  accountDeleted,
}: AuthScreenProps) {
  const [invited] = useState(() => Boolean(readJoinCode()));
  const [last, setLast] = useState<LastLogin | null>(readLastLogin);
  // Opened from a family invite link, so this is most likely a new person
  const [view, setView] = useState<View>(invited && !last ? "signup" : "login");
  const [email, setEmail] = useState(last?.email ?? "");
  const [account, setAccount] = useState<NewAccount>({
    step: 1,
    name: "",
    phone: "",
    email: "",
    password: "",
  });
  const [sent, setSent] = useState<SentEmail | null>(null);

  useEffect(() => {
    if (resetFailed) setView("forgot");
  }, [resetFailed]);

  function logInWith(address: string) {
    if (address !== last?.email) setLast(null);
    setEmail(address);
    setView("login");
  }

  function waitFor(next: SentEmail) {
    setSent(next);
    setView("sent");
  }

  const firstName = last?.name.trim().split(/\s+/)[0];
  const title = {
    login: firstName ? `Welcome back, ${firstName}` : "Welcome to Spendli",
    signup: "Create your account",
    forgot: "Forgot your password?",
    sent: "Check your email",
  }[view];
  const tabbed = view === "login" || view === "signup";

  return (
    <AuthLayout title={title} showPoints={tabbed && !last}>
      {!isSupabaseConfigured() && (
        <p className="mb-4 rounded-xl border border-[#ff0054]/40 p-3 text-sm">
          Setup needed: add NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, and run the files in
          supabase/migrations.
        </p>
      )}

      {accountDeleted && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-[#390099]/30 bg-[#390099]/5 p-3 text-center text-sm"
        >
          Your account is deleted. Thank you for using Spendli.
        </p>
      )}

      <Collapse open={tabbed}>
        {invited && (
          <p className="mb-4 rounded-xl border border-[#390099]/30 bg-[#390099]/5 p-3 text-center text-sm">
            You are invited to a family. Create your account, or log in if you
            have one. Then you can ask to join.
          </p>
        )}
        <div className="relative grid grid-cols-2 rounded-2xl bg-[#390099]/10 p-1 dark:!bg-white/10">
          <span
            aria-hidden
            className={`absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-xl bg-[#390099] transition-transform duration-300 motion-reduce:transition-none ${
              view === "signup" ? "translate-x-full" : ""
            }`}
          />
          {TABS.map((tab) => (
            <button
              key={tab.view}
              type="button"
              aria-pressed={view === tab.view}
              onClick={() => setView(tab.view)}
              className={`relative min-h-[44px] rounded-xl px-2 text-sm font-medium transition-colors duration-300 ${
                view === tab.view ? "text-[#FFFFFF]" : "text-[#000000]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </Collapse>

      <Collapse open={view === "login"}>
        <LoginForm
          last={last}
          email={email}
          onEmail={setEmail}
          onNotMe={() => {
            forgetLastLogin();
            setLast(null);
            setEmail("");
          }}
          onForgot={() => setView("forgot")}
          onNotConfirmed={(address) =>
            waitFor({ kind: "confirm", email: address, justNow: false })
          }
          onDone={onAuthSuccess}
        />
      </Collapse>

      <Collapse open={view === "signup"}>
        <SignupForm
          value={account}
          onChange={(change) => setAccount((now) => ({ ...now, ...change }))}
          onLogIn={logInWith}
          onConfirm={(address) =>
            waitFor({ kind: "confirm", email: address, justNow: true })
          }
          onDone={onAuthSuccess}
        />
      </Collapse>

      <Collapse open={view === "forgot"}>
        <ForgotForm
          email={email}
          linkFailed={Boolean(resetFailed)}
          onEmail={setEmail}
          onSent={(address) =>
            waitFor({ kind: "reset", email: address, justNow: true })
          }
          onBack={() => logInWith(email)}
        />
      </Collapse>

      <Collapse open={view === "sent"}>
        {sent && (
          <CheckEmail
            sent={sent}
            onChangeEmail={() => {
              if (sent.kind === "reset") setView("forgot");
              // Typed under "Create Account" a moment ago, or at login
              else if (sent.justNow) setView("signup");
              else {
                setLast(null);
                setView("login");
              }
            }}
            onLogIn={() => logInWith(sent.email)}
            onDone={onAuthSuccess}
          />
        )}
      </Collapse>
    </AuthLayout>
  );
}
