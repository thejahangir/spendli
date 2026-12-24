import { isAuthRetryableFetchError } from "@supabase/supabase-js";

const FRIENDLY: Record<string, string> = {
  invalid_credentials: "That email or password is not right. Please try again.",
  email_not_confirmed: "Please enter the code we sent you first.",
  phone_not_confirmed: "Please enter the code we sent you first.",
  otp_expired:
    "This code is not right, or it is too old. Check it, or ask for a new one.",
  phone_exists: "This number already has an account. Please log in.",
  phone_provider_disabled:
    "Codes by SMS do not work right now. Please use your email.",
  sms_send_failed:
    "The SMS could not be sent. Check the number, or use your email.",
  over_sms_send_rate_limit:
    "We just sent an SMS. Please wait a minute before asking again.",
  user_already_exists: "This email already has an account. Please log in.",
  email_exists: "This email already has an account. Please log in.",
  weak_password: "This password is too easy to guess. Please make it longer.",
  same_password: "This is your old password. Please choose a new one.",
  email_address_invalid: "Please check the email address.",
  email_address_not_authorized:
    "The email could not be sent. Please try again later.",
  validation_failed: "Please check what you typed.",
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
