import { isAuthRetryableFetchError } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

export const OTP_LENGTH = 6;

/** Emails a one-time code. Creates the auth user on first sign-in. */
export async function sendLoginCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

/** Exchanges the emailed code for a session. */
export async function verifyLoginCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw error;
}

export async function logout() {
  await supabase.auth.signOut();
}

export function authErrorMessage(error: unknown): string {
  if (isAuthRetryableFetchError(error)) return "Network error. Check your connection.";
  const code = (error as { code?: string })?.code ?? "";
  switch (code) {
    case "email_address_invalid":
    case "validation_failed":
      return "That email address doesn't look right.";
    case "otp_expired":
      return "That code is wrong or has expired. Check it, or request a new one.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
    case "otp_disabled":
    case "signup_disabled":
    case "email_provider_disabled":
      return "Email sign-in is not enabled for this account in Supabase Auth.";
    default:
      return "Something went wrong. Please try again.";
  }
}
