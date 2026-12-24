import { useEffect, useState } from "react";
import { emailProblem } from "@/lib/email";
import { readPhone } from "@/lib/phone-number";

/**
 * What someone logs in with: an email, or a mobile number like +919876543210.
 * Both are kept as plain text. Only an email has an "@".
 */
export const isPhoneLogin = (login: string) => !login.includes("@");

/** For Supabase, which wants one or the other */
export const loginKey = (login: string) =>
  isPhoneLogin(login) ? { phone: login } : { email: login };

/** Supabase keeps the number without the "+" */
export const loginOf = (user: { email?: string; phone?: string }): string =>
  user.email || (user.phone ? `+${user.phone.replace(/^\+/, "")}` : "");

/** "+919876543210" is easier to read as "+91 98765 43210" */
export const showLogin = (login: string): string =>
  isPhoneLogin(login) ? (readPhone(login) ?? login) : login;

/** What was typed, ready to use, or what is wrong with it */
export function readLogin(
  text: string,
  withPhone: boolean
): { login: string; problem: null } | { login: null; problem: string } {
  const typed = text.trim();
  if (withPhone && !typed) {
    return { login: null, problem: "Please enter your email or mobile number." };
  }
  if (withPhone && /^[+\d][\d\s()-]*$/.test(typed)) {
    const phone = readPhone(typed);
    return phone
      ? { login: phone.replace(/\s/g, ""), problem: null }
      : { login: null, problem: "Please enter the whole mobile number." };
  }
  const problem = emailProblem(typed);
  return problem ? { login: null, problem } : { login: typed, problem: null };
}

/** Kept in this window while a new password must be chosen */
export const RESET_KEY = "spendli_new_password";

/** The ways to log in that are turned on in Supabase */
export interface LoginWays {
  google: boolean;
  phone: boolean;
  /** A new account with an email must enter a code first */
  emailCode: boolean;
}

let asked: Promise<LoginWays | "failed"> | null = null;

function askLoginWays(): Promise<LoginWays | "failed"> {
  asked ??= fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" },
  })
    .then(async (answer): Promise<LoginWays> => {
      if (!answer.ok) throw new Error("No settings");
      const settings = await answer.json();
      return {
        google: settings?.external?.google === true,
        phone: settings?.external?.phone === true,
        emailCode: settings?.mailer_autoconfirm === false,
      };
    })
    .catch(() => {
      // Asked again next time
      asked = null;
      return "failed" as const;
    });
  return asked;
}

/** Null while nobody knows yet */
export function useLoginWays(): LoginWays | "failed" | null {
  const [ways, setWays] = useState<LoginWays | "failed" | null>(null);
  useEffect(() => {
    let isOpen = true;
    const ask = () =>
      void askLoginWays().then((found) => {
        if (isOpen) setWays(found);
      });
    ask();
    window.addEventListener("online", ask);
    return () => {
      isOpen = false;
      window.removeEventListener("online", ask);
    };
  }, []);
  return ways;
}

/** False until SMS is set up, so nobody waits for a code that cannot come */
export function usePhoneReady(): boolean {
  const ways = useLoginWays();
  return ways !== null && ways !== "failed" && ways.phone;
}

/** Someone who only uses Google has no password in Spendli */
export function hasPassword(user: {
  app_metadata?: { provider?: string; providers?: string[] };
}): boolean {
  const { provider, providers } = user.app_metadata ?? {};
  const known = providers ?? (provider ? [provider] : []);
  return !known.length || known.some((way) => way === "email" || way === "phone");
}
