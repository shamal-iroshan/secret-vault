import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";

import { AuthLayout, Splash } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { isLoginLink, logout } from "@/features/auth/emailLink";
import { FinishSignIn } from "@/features/auth/FinishSignIn";
import { SignInPage } from "@/features/auth/SignInPage";
import { VaultGate } from "@/features/vault/VaultGate";
import { isEmailAllowed, missingConfig } from "@/lib/config";
import { auth } from "@/lib/firebase";

/**
 * loading -> signed out -> (email link) -> signed in -> VaultGate
 *   (create key | unlock) -> vault
 */
export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [finishingLogin, setFinishingLogin] = useState(() => isLoginLink());

  useEffect(() => onAuthStateChanged(auth, setUser), []);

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

  if (finishingLogin) return <FinishSignIn onDone={() => setFinishingLogin(false)} />;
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

  // Keyed by uid so switching accounts always drops the in-memory key.
  return <VaultGate key={user.uid} user={user} />;
}
