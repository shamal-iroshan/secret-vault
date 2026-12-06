import { type SubmitEvent, useState } from "react";
import { MailCheck } from "lucide-react";

import { AuthLayout, FormError } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage, sendLoginLink } from "@/features/auth/emailLink";
import { config, isEmailAllowed } from "@/lib/config";

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    setError("");

    // Don't reveal whether the address is allowed: just pretend to send.
    if (!isEmailAllowed(address)) {
      setSentTo(address);
      return;
    }

    setSending(true);
    try {
      await sendLoginLink(address);
      setSentTo(address);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your inbox"
        description={
          <>
            If <span className="font-medium text-foreground">{sentTo}</span> can access
            this vault, a sign-in link is on its way. Open it on this device.
          </>
        }
      >
        <div className="flex flex-col items-center gap-4">
          <MailCheck className="size-8 text-muted-foreground" />
          {config.useEmulators && (
            <p className="text-center text-xs text-muted-foreground">
              Emulator mode: the link is in the Emulator UI (localhost:4000 →
              Authentication) or the emulator logs.
            </p>
          )}
          <Button variant="ghost" size="sm" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Sign in" description="We'll email you a one-time sign-in link.">
      <form onSubmit={handleSubmit} className="space-y-4">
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
        <Button type="submit" className="w-full" size="lg" disabled={sending}>
          {sending ? "Sending…" : "Send sign-in link"}
        </Button>
      </form>
    </AuthLayout>
  );
}
