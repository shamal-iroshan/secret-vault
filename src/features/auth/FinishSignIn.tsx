import { type SubmitEvent, useEffect, useRef, useState } from "react";

import { AuthLayout, FormError, Splash } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authErrorMessage,
  completeLogin,
  pendingLoginEmail,
} from "@/features/auth/emailLink";

type Props = { onDone: () => void };

/** Handles the page opened from the emailed sign-in link. */
export function FinishSignIn({ onDone }: Props) {
  const [savedEmail] = useState(pendingLoginEmail);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(Boolean(savedEmail));
  const [error, setError] = useState("");
  const started = useRef(false);

  async function finish(address: string) {
    setBusy(true);
    setError("");
    try {
      await completeLogin(address);
      onDone();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  }

  // Same device: we know the email, complete immediately (once, even in StrictMode).
  useEffect(() => {
    if (savedEmail && !started.current) {
      started.current = true;
      void finish(savedEmail);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEmail]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void finish(email.trim());
  }

  function backToSignIn() {
    window.history.replaceState(null, "", "/");
    onDone();
  }

  if (busy) return <Splash label="Signing you in…" />;

  if (savedEmail && error) {
    return (
      <AuthLayout title="That link didn't work" description={error}>
        <Button className="w-full" size="lg" onClick={backToSignIn}>
          Back to sign in
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Confirm your email"
      description="You opened the link on a different device or browser. Enter the email you used to request it."
      action={
        <Button variant="ghost" size="sm" onClick={backToSignIn}>
          Cancel
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="confirm-email">Email</Label>
          <Input
            id="confirm-email"
            type="email"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" size="lg">
          Continue
        </Button>
      </form>
    </AuthLayout>
  );
}
