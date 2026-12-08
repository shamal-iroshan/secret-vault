import { type SubmitEvent, useState } from "react";
import { LogOut } from "lucide-react";

import { AuthLayout, FormError } from "@/components/AuthLayout";
import { PasswordInput } from "@/components/PasswordInput";
import { StrengthMeter } from "@/components/StrengthMeter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { logout } from "@/features/auth/emailOtp";
import { createVault } from "@/features/vault/vaultApi";
import { MIN_KEY_LENGTH } from "@/lib/crypto";
import type { VaultMeta } from "@/types/vault";

type Props = {
  uid: string;
  email: string | null;
  onCreated: (meta: VaultMeta, key: CryptoKey) => void;
};

export function SetupKeyPage({ uid, email, onCreated }: Props) {
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (passphrase.length < MIN_KEY_LENGTH) {
      setError(`Use at least ${MIN_KEY_LENGTH} characters.`);
      return;
    }
    if (passphrase !== confirm) {
      setError("The two keys don't match.");
      return;
    }
    setBusy(true);
    try {
      const { meta, key } = await createVault(uid, passphrase);
      onCreated(meta, key);
    } catch (err) {
      console.error(err);
      setError("Could not create the vault. Check that your email is in the database's allowed_emails table.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Create your encryption key"
      description={
        <>
          Signed in as {email}. This key encrypts everything in your browser. It is never
          sent or stored anywhere.
        </>
      }
      action={
        <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => void logout()}>
          <LogOut />
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="new-key">Encryption key</Label>
          <PasswordInput
            id="new-key"
            autoFocus
            required
            autoComplete="new-password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <StrengthMeter value={passphrase} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-key">Confirm key</Label>
          <PasswordInput
            id="confirm-key"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
        <label className="flex items-start gap-2.5 rounded-lg border p-3 text-sm text-muted-foreground">
          <Checkbox
            className="mt-0.5"
            checked={understood}
            onCheckedChange={(checked) => setUnderstood(checked === true)}
          />
          If I lose this key, my data cannot be recovered by anyone.
        </label>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" size="lg" disabled={!understood || busy}>
          {busy ? "Creating vault…" : "Create vault"}
        </Button>
      </form>
    </AuthLayout>
  );
}
