"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthLayout } from "@/components/auth/auth-layout";
import { CheckEmail } from "@/components/auth/check-email";
import { EnterCode, type SentCode } from "@/components/auth/enter-code";
import { ForgotForm } from "@/components/auth/forgot-form";
import { GoogleButton } from "@/components/auth/google-button";
import { LoginForm } from "@/components/auth/login-form";
import { PolicyLine } from "@/components/auth/policy-line";
import { SignupForm, type NewAccount } from "@/components/auth/signup-form";
import { Collapse } from "@/components/ui/collapse";
import { readJoinCode } from "@/lib/family";
import {
  forgetLastLogin,
  readLastLogin,
  type LastLogin,
} from "@/lib/last-login";
import { isPhoneLogin, showLogin, useLoginWays } from "@/lib/login-id";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type View = "login" | "signup" | "forgot" | "sent" | "code";

const TABS = [
  { view: "login", label: "Log In" },
  { view: "signup", label: "Create Account" },
] as const;

interface AuthScreenProps {
  onAuthSuccess: () => void;
  /** Logged in with a code by SMS, to choose a new password */
  onResetByPhone: () => void;
  /** The link in the "Forgot password" email did not work */
  resetFailed?: boolean;
  /** Came back from Google without being logged in */
  googleFailed?: boolean;
  /** Just now, from My Profile */
  accountDeleted?: boolean;
}

export function AuthScreen({
  onAuthSuccess,
  onResetByPhone,
  resetFailed,
  googleFailed,
  accountDeleted,
}: AuthScreenProps) {
  const ways = useLoginWays();
  const [invited] = useState(() => Boolean(readJoinCode()));
  const [last, setLast] = useState<LastLogin | null>(readLastLogin);
  // Opened from a family invite link, so this is most likely a new person
  const [view, setView] = useState<View>(invited && !last ? "signup" : "login");
  const [email, setEmail] = useState(last ? showLogin(last.login) : "");
  const [account, setAccount] = useState<NewAccount>({
    step: 1,
    name: "",
    phone: "",
    email: "",
    password: "",
    codeBy: "email",
  });
  // Where the "Forgot password" link went
  const [linkTo, setLinkTo] = useState("");
  const [sent, setSent] = useState<SentCode | null>(null);

  useEffect(() => {
    if (resetFailed) setView("forgot");
  }, [resetFailed]);

  function logInWith(login: string) {
    if (login !== last?.login) setLast(null);
    setEmail(login && showLogin(login));
    setView("login");
  }

  function askCode(next: SentCode) {
    setSent(next);
    setView("code");
  }

  const firstName = last?.name.trim().split(/\s+/)[0];
  const title = {
    login: firstName ? `Welcome back, ${firstName}` : "Welcome to Spendli",
    signup: "Create your account",
    forgot: "Forgot your password?",
    sent: "Check your email",
    code: "Enter your code",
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

      {googleFailed && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-center text-sm font-medium text-[#ff0054]"
        >
          Google did not log you in. Please try again.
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
          onNotConfirmed={(login) =>
            askCode({ kind: "confirm", login, justNow: false })
          }
          onDone={onAuthSuccess}
        />
        <p className="-mb-3 mt-1 flex justify-center gap-6 text-xs font-medium text-[#390099]">
          <Link href="/privacy" className="py-3">
            Privacy Policy
          </Link>
          <Link href="/terms" className="py-3">
            Terms of Use
          </Link>
        </p>
      </Collapse>

      <Collapse open={view === "signup"}>
        {ways === null ? (
          <p role="status" className="pt-5 text-center text-sm">
            One moment...
          </p>
        ) : ways !== "failed" && ways.google ? (
          // Google has checked the email already. The rest is asked afterwards.
          <div className="space-y-4 pt-5 text-center">
            <p className="text-sm">
              Use your Google account. There is no new password to remember.
            </p>
            <GoogleButton />
            <p className="text-xs">
              <PolicyLine />
            </p>
          </div>
        ) : (
          <SignupForm
            value={account}
            onChange={(change) => setAccount((now) => ({ ...now, ...change }))}
            onLogIn={logInWith}
            onConfirm={(login) =>
              askCode({ kind: "confirm", login, justNow: true })
            }
            onDone={onAuthSuccess}
          />
        )}
      </Collapse>

      <Collapse open={view === "forgot"}>
        <ForgotForm
          email={email}
          linkFailed={Boolean(resetFailed)}
          onEmail={setEmail}
          onSent={(login) => {
            if (isPhoneLogin(login)) {
              askCode({ kind: "reset", login, justNow: true });
              return;
            }
            setLinkTo(login);
            setView("sent");
          }}
          onBack={() => setView("login")}
        />
      </Collapse>

      <Collapse open={view === "sent"}>
        {linkTo && (
          <CheckEmail
            key={linkTo}
            email={linkTo}
            onChangeEmail={() => setView("forgot")}
            onLogIn={() => logInWith(linkTo)}
          />
        )}
      </Collapse>

      <Collapse open={view === "code"}>
        {sent && (
          <EnterCode
            sent={sent}
            onChangeLogin={() => {
              if (sent.kind === "reset") setView("forgot");
              // Typed under "Create Account" a moment ago, or at login
              else if (sent.justNow) setView("signup");
              else {
                setLast(null);
                setView("login");
              }
            }}
            onDone={sent.kind === "reset" ? onResetByPhone : onAuthSuccess}
          />
        )}
      </Collapse>
    </AuthLayout>
  );
}
