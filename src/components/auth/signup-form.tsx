"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ArrowLeft, Lock, User } from "lucide-react";
import {
  EmailField,
  FieldError,
  focusField,
  useAuthCall,
  wrongBox,
} from "@/components/auth/parts";
import {
  POLICIES,
  PolicyDialog,
  type Policy,
} from "@/components/about/policy-text";
import { ErrorNote } from "@/components/budgets/parts";
import {
  PasswordHint,
  SHORTEST_PASSWORD,
} from "@/components/profile/new-password-fields";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { authErrorText } from "@/lib/auth-errors";
import { emailProblem } from "@/lib/email";
import { readPhone } from "@/lib/phone-number";
import { createClient } from "@/lib/supabase/client";

/** Kept by the page, so nothing is typed twice after looking elsewhere */
export interface NewAccount {
  step: 1 | 2;
  name: string;
  phone: string;
  email: string;
  password: string;
}

const BOX_IDS = {
  name: "fullName",
  phone: "phoneNumber",
  email: "signup-email",
  password: "signup-password",
} as const;

type Box = keyof typeof BOX_IDS;

interface SignupFormProps {
  value: NewAccount;
  onChange: (change: Partial<NewAccount>) => void;
  /** This email already has an account */
  onLogIn: (email: string) => void;
  onConfirm: (email: string) => void;
  onDone: () => void;
}

export function SignupForm({
  value,
  onChange,
  onLogIn,
  onConfirm,
  onDone,
}: SignupFormProps) {
  const errorId = useId();
  const { step, name, phone, email, password } = value;
  const [wrong, setWrong] = useState<Partial<Record<Box, string>>>({});
  const [taken, setTaken] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<Policy | null>(null);
  const { busy, call } = useAuthCall();

  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    focusField(step === 2 ? BOX_IDS.email : BOX_IDS.name);
  }, [step]);

  function change(box: Box, text: string) {
    onChange({ [box]: text });
    setWrong((now) => ({ ...now, [box]: undefined }));
    setTaken(false);
    setError(null);
  }

  /** Shows what is wrong and goes to the first such box */
  function stopAt(problems: [Box, string | null][]): boolean {
    const found = problems.filter(([, text]) => text);
    setWrong(Object.fromEntries(found));
    if (found.length) focusField(BOX_IDS[found[0][0]]);
    return found.length > 0;
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fullPhone = readPhone(phone);
    if (step === 1) {
      const stopped = stopAt([
        ["name", name.trim() ? null : "Please enter your name."],
        [
          "phone",
          fullPhone
            ? null
            : "Please enter all 10 numbers. For another country, start with +.",
        ],
      ]);
      if (!stopped) onChange({ step: 2 });
      return;
    }

    const stopped = stopAt([
      ["email", emailProblem(email)],
      [
        "password",
        password.length < SHORTEST_PASSWORD
          ? `Please use at least ${SHORTEST_PASSWORD} letters or numbers.`
          : null,
      ],
    ]);
    if (stopped) return;

    const address = email.trim();
    let next = () => onConfirm(address);
    void call(
      async () => {
        const { data, error: problem } = await createClient().auth.signUp({
          email: address,
          password,
          options: {
            data: { full_name: name.trim(), phone_number: fullPhone },
          },
        });
        if (data.session) next = onDone;
        // Supabase does not call it an error when the email is in use
        else if (data.user?.identities?.length === 0) {
          next = () => setTaken(true);
        }
        return { error: problem };
      },
      (problem) => {
        if (!problem) return next();
        const text = authErrorText(problem);
        if (/already_exists|email_exists/.test(problem.code ?? "")) {
          setTaken(true);
        } else if (problem.code === "weak_password") {
          setWrong({ password: text });
        } else {
          setError(text);
        }
      }
    );
  }

  return (
    <form noValidate onSubmit={submit} className="pt-5">
      <div className="flex min-h-[44px] items-center gap-2">
        {step === 2 && (
          <button
            type="button"
            aria-label="Back to step 1"
            onClick={() => onChange({ step: 1 })}
            className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-[#390099]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <p className="flex-1 text-sm font-medium" aria-live="polite">
          Step {step} of 2
        </p>
        <span aria-hidden className="flex gap-1.5">
          {[1, 2].map((n) => (
            <span
              key={n}
              className={`h-1.5 w-10 rounded-full transition-colors duration-300 ${
                n <= step ? "bg-[#9e0059]" : "bg-[#9e0059]/20"
              }`}
            />
          ))}
        </span>
      </div>

      <Collapse open={step === 1}>
        <div className="space-y-4 pb-4 pt-2">
          <div>
            <Label htmlFor={BOX_IDS.name}>Your name</Label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#390099]" />
              <Input
                id={BOX_IDS.name}
                name="name"
                autoComplete="name"
                autoCapitalize="words"
                maxLength={60}
                placeholder="e.g. Sunita"
                value={name}
                aria-invalid={Boolean(wrong.name)}
                aria-describedby={wrong.name ? `${errorId}-name` : undefined}
                onChange={(e) => change("name", e.target.value)}
                className={`pl-11 ${wrong.name ? wrongBox : ""}`}
              />
            </div>
            <FieldError id={`${errorId}-name`}>{wrong.name}</FieldError>
          </div>
          <div>
            <Label htmlFor={BOX_IDS.phone}>WhatsApp number</Label>
            <div className="mt-1.5">
              <PhoneInput
                id={BOX_IDS.phone}
                value={phone}
                aria-invalid={Boolean(wrong.phone)}
                aria-describedby={`${errorId}-phone`}
                onChange={(text) => change("phone", text)}
                className={wrong.phone ? wrongBox : ""}
              />
            </div>
            <div id={`${errorId}-phone`}>
              <FieldError>{wrong.phone}</FieldError>
              <p className="mt-1.5 text-xs">
                Your family uses this to call or message you.
              </p>
            </div>
          </div>
        </div>
      </Collapse>

      <Collapse open={step === 2}>
        <div className="space-y-4 pb-4 pt-2">
          <div>
            <EmailField
              id={BOX_IDS.email}
              value={email}
              error={wrong.email ?? null}
              onChange={(text) => change("email", text)}
            />
            <Collapse open={taken}>
              <div
                role="alert"
                className="mt-2 flex items-center gap-3 rounded-xl border border-[#390099]/30 bg-[#390099]/5 p-3 text-sm"
              >
                <span className="flex-1">
                  This email already has an account.
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onLogIn(email.trim())}
                >
                  Log In
                </Button>
              </div>
            </Collapse>
          </div>
          <div>
            <Label htmlFor={BOX_IDS.password}>Choose a password</Label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 z-10 h-5 w-5 text-[#390099]" />
              <PasswordInput
                id={BOX_IDS.password}
                name="password"
                autoComplete="new-password"
                value={password}
                aria-invalid={Boolean(wrong.password)}
                aria-describedby={`${errorId}-password`}
                onChange={(e) => change("password", e.target.value)}
                className={`pl-11 ${wrong.password ? wrongBox : ""}`}
              />
            </div>
            <div id={`${errorId}-password`}>
              <FieldError>{wrong.password}</FieldError>
              <PasswordHint password={password} />
            </div>
          </div>
          <ErrorNote text={error} />
        </div>
      </Collapse>

      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {step === 1 ? "Next" : busy ? "Creating..." : "Create Account"}
      </Button>
      <Collapse open={step === 2}>
        <p className="pt-3 text-center text-xs">
          By creating an account, you agree to the{" "}
          {(["terms", "privacy"] as const).map((policy, i) => (
            <Fragment key={policy}>
              {i > 0 && " and "}
              <button
                type="button"
                onClick={() => setReading(policy)}
                className="-my-3 py-3 font-medium text-[#390099] underline underline-offset-2"
              >
                {POLICIES[policy].title}
              </button>
            </Fragment>
          ))}
          .
        </p>
      </Collapse>
      {reading && (
        <PolicyDialog policy={reading} onClose={() => setReading(null)} />
      )}
    </form>
  );
}
