import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { AuthLayout, Splash } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/emailOtp";
import { SignInPage } from "@/features/auth/SignInPage";
import { VaultGate } from "@/features/vault/VaultGate";
import { isEmailAllowed, missingConfig } from "@/lib/config";
import { supabase } from "@/lib/supabase";

/**
 * loading -> signed out -> (email + OTP code) -> signed in -> VaultGate
 *   (create key | unlock) -> vault
 */
export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    // Fires INITIAL_SESSION on subscribe, then on every sign-in/out/refresh.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      // Token refreshes hand us a new User object; keep the old one if it's the same account.
      setUser((prev) => (prev && next && prev.id === next.id ? prev : next));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const missing = missingConfig();
  if (missing.length > 0) {
    return (
      <AuthLayout
        title="Not configured"
        description={`Missing environment variables: ${missing.join(", ")}`}
      >
        {null}
      </AuthLayout>
    );
  }

  if (user === undefined) return <Splash />;
  if (!user) return <SignInPage />;

  if (!isEmailAllowed(user.email)) {
    return (
      <AuthLayout title="Access denied" description={`${user.email} can't use this vault.`}>
        <Button className="w-full" variant="outline" onClick={() => void logout()}>
          Sign out
        </Button>
      </AuthLayout>
    );
  }

  // Keyed by user id so switching accounts always drops the in-memory key.
  return <VaultGate key={user.id} user={user} />;
}
