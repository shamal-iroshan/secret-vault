import { type SubmitEvent, useState } from "react";
import { MailCheck } from "lucide-react";

import { AuthLayout, FormError } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authErrorMessage,
  OTP_LENGTH,
  sendLoginCode,
  verifyLoginCode,
} from "@/features/auth/emailOtp";
import { isEmailAllowed, isLocalSupabase } from "@/lib/config";

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function requestCode(address: string) {
    setError("");
    setCode("");

    // Don't reveal whether the address is allowed: just pretend to send.
    if (!isEmailAllowed(address)) {
      setSentTo(address);
      return;
    }

    setBusy(true);
    try {
      await sendLoginCode(address);
      setSentTo(address);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function handleEmailSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void requestCode(email.trim());
  }

  async function handleCodeSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sentTo) return;
    setError("");
    setBusy(true);
    try {
      // On success, onAuthStateChange in App swaps this page out.
      await verifyLoginCode(sentTo, code);
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  }

  function useDifferentEmail() {
    setSentTo(null);
    setCode("");
    setError("");
  }

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your inbox"
        description={
          <>
            If <span className="font-medium text-foreground">{sentTo}</span> can access
            this vault, a {OTP_LENGTH}-digit sign-in code is on its way.
          </>
        }
      >
        <form onSubmit={handleCodeSubmit} className="space-y-4">
          <div className="flex justify-center">
            <MailCheck className="size-8 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="otp">Sign-in code</Label>
            <Input
              id="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              pattern={`\\d{${OTP_LENGTH}}`}
              maxLength={OTP_LENGTH}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              placeholder={"0".repeat(OTP_LENGTH)}
              className="text-center font-mono text-lg tracking-[0.5em]"
            />
          </div>
          <FormError>{error}</FormError>
          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={busy || code.length !== OTP_LENGTH}
          >
            {busy ? "Verifying…" : "Sign in"}
          </Button>
          {isLocalSupabase() && (
            <p className="text-center text-xs text-muted-foreground">
              Local Supabase: the code is in the mail catcher at localhost:54324.
            </p>
          )}
          <div className="flex justify-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void requestCode(sentTo)}
            >
              Resend code
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={useDifferentEmail}>
              Use a different email
            </Button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Sign in" description="We'll email you a one-time sign-in code.">
      <form onSubmit={handleEmailSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" size="lg" disabled={busy}>
          {busy ? "Sending…" : "Send sign-in code"}
        </Button>
      </form>
    </AuthLayout>
  );
}
