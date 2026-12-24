"use client";

import { MailCheck } from "lucide-react";
import { sendResetEmail } from "@/components/auth/forgot-form";
import { SendAgain } from "@/components/auth/send-again";

const linkClass = "min-h-[44px] w-full text-sm font-medium text-[#390099]";

interface CheckEmailProps {
  email: string;
  onChangeEmail: () => void;
  onLogIn: () => void;
}

/** Waiting for someone to open the "Forgot password" link in their email */
export function CheckEmail({ email, onChangeEmail, onLogIn }: CheckEmailProps) {
  return (
    <div className="space-y-4 text-center">
      <MailCheck className="mx-auto h-12 w-12 text-[#390099]" />
      <div role="status" className="space-y-2 text-sm">
        <p>If this email has a Spendli account, a link is on its way to</p>
        <p className="break-all text-base font-medium">{email}</p>
        <p>
          Open it on this same phone. Not there? Please also look in your spam
          folder.
        </p>
      </div>
      <SendAgain justNow send={() => sendResetEmail(email)} />
      <div>
        <button type="button" onClick={onChangeEmail} className={linkClass}>
          Wrong email? Change it
        </button>
        <button type="button" onClick={onLogIn} className={linkClass}>
          Back to Log In
        </button>
      </div>
    </div>
  );
}
