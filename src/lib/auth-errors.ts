import { isAuthRetryableFetchError } from "@supabase/supabase-js";

const FRIENDLY: Record<string, string> = {
  invalid_credentials: "That email or password is not right. Please try again.",
  email_not_confirmed:
    "Please open the email we sent you and confirm your account first.",
  user_already_exists: "This email already has an account. Please log in.",
  email_exists: "This email already has an account. Please log in.",
  weak_password: "This password is too easy to guess. Please make it longer.",
  same_password: "This is your old password. Please choose a new one.",
  email_address_invalid: "Please check the email address.",
  validation_failed: "Please check the email address.",
  over_email_send_rate_limit:
    "We just sent an email. Please wait a few minutes before asking again.",
  over_request_rate_limit:
    "Too many tries. Please wait a few minutes and try again.",
  signup_disabled: "New accounts cannot be made right now.",
  reauthentication_needed:
    "Please log out, log in again and then change your password.",
};

/** What went wrong with login or a password, in everyday words */
export function authErrorText(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (isAuthRetryableFetchError(error) || /fetch|network/i.test(message ?? "")) {
    return "Could not reach Spendli. Check your internet and try again.";
  }
  return FRIENDLY[code ?? ""] ?? "That did not work. Please try again.";
}
