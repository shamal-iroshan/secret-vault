import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";

import { AuthLayout, Splash } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/emailLink";
import { AppShell } from "@/features/shell/AppShell";
import { SetupKeyPage } from "@/features/vault/SetupKeyPage";
import { UnlockPage } from "@/features/vault/UnlockPage";
import { loadVaultMeta } from "@/features/vault/vaultApi";
import { VaultProvider } from "@/features/vault/VaultProvider";
import { useIdleLock } from "@/hooks/useIdleLock";
import { flushClipboard } from "@/lib/clipboard";
import { useSettings } from "@/lib/settings";
import type { VaultMeta } from "@/types/vault";

type MetaState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; meta: VaultMeta | null };

/** Signed in -> (create key | unlock) -> vault. The CryptoKey lives only here, in memory. */
export function VaultGate({ user }: { user: User }) {
  const [state, setState] = useState<MetaState>({ status: "loading" });
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const settings = useSettings();

  useEffect(() => {
    let cancelled = false;
    loadVaultMeta(user.uid)
      .then((meta) => !cancelled && setState({ status: "ready", meta }))
      .catch((err) => {
        console.error(err);
        if (cancelled) return;
        const denied = (err as { code?: string })?.code === "permission-denied";
        setState({
          status: "error",
          message: denied
            ? "This account is not allowed to access the vault (Firestore rules denied access)."
            : "Could not reach the database. Check your connection and try again.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [user.uid]);

  const lock = useCallback(() => {
    flushClipboard();
    setVaultKey(null);
  }, []);

  const onRekeyed = useCallback((meta: VaultMeta, key: CryptoKey) => {
    setState({ status: "ready", meta });
    setVaultKey(key);
  }, []);

  useIdleLock(
    vaultKey ? settings.autoLockMinutes : 0,
    Boolean(vaultKey) && settings.lockOnHide,
    lock,
  );

  if (state.status === "loading") return <Splash />;

  if (state.status === "error") {
    return (
      <AuthLayout title="Access denied" description={state.message}>
        <Button className="w-full" variant="outline" onClick={() => void logout()}>
          Sign out
        </Button>
      </AuthLayout>
    );
  }

  if (!state.meta) {
    return (
      <SetupKeyPage
        uid={user.uid}
        email={user.email}
        onCreated={(meta, key) => {
          setState({ status: "ready", meta });
          setVaultKey(key);
        }}
      />
    );
  }

  if (!vaultKey) {
    return <UnlockPage email={user.email} meta={state.meta} onUnlocked={setVaultKey} />;
  }

  return (
    <VaultProvider
      user={user}
      meta={state.meta}
      vaultKey={vaultKey}
      onRekeyed={onRekeyed}
      onLock={lock}
    >
      <AppShell />
    </VaultProvider>
  );
}
