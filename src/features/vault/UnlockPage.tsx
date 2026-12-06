import { type SubmitEvent, useState } from "react";
import { LogOut } from "lucide-react";

import { AuthLayout, FormError } from "@/components/AuthLayout";
import { PasswordInput } from "@/components/PasswordInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { logout } from "@/features/auth/emailLink";
import { unlockKey, WrongKeyError } from "@/lib/crypto";
import type { VaultMeta } from "@/types/vault";

type Props = {
  email: string | null;
  meta: VaultMeta;
  onUnlocked: (key: CryptoKey) => void;
};

export function UnlockPage({ email, meta, onUnlocked }: Props) {
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const key = await unlockKey(passphrase, meta.salt, meta.kdf, meta.keyCheck);
      setPassphrase("");
      onUnlocked(key);
    } catch (err) {
      setError(err instanceof WrongKeyError ? "Wrong encryption key." : "Could not unlock the vault.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Unlock vault"
      description={email}
      action={
        <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => void logout()}>
          <LogOut />
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="unlock-key">Encryption key</Label>
          <PasswordInput
            id="unlock-key"
            autoFocus
            required
            autoComplete="current-password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            aria-invalid={Boolean(error)}
          />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" size="lg" disabled={busy || !passphrase}>
          {busy ? "Unlocking…" : "Unlock"}
        </Button>
      </form>
    </AuthLayout>
  );
}
