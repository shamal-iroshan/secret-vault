import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

import { config } from "@/lib/config";

export const EMULATOR_PORTS = { auth: 9099, firestore: 8180 } as const;

const app = initializeApp({
  apiKey: config.firebaseApiKey || "missing-api-key",
  authDomain: config.firebaseAuthDomain,
  projectId: config.firebaseProjectId || "missing-project-id",
  appId: config.firebaseAppId || undefined,
});

// initializeAuth without a popup/redirect resolver: email-link sign-in doesn't
// need it, and it avoids loading Firebase's auth iframe (strict CSP).
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
});
export const db = getFirestore(app);

if (config.useEmulators) {
  connectAuthEmulator(
    auth,
    `http://${config.emulatorHost}:${EMULATOR_PORTS.auth}`,
    { disableWarnings: true },
  );
  connectFirestoreEmulator(db, config.emulatorHost, EMULATOR_PORTS.firestore);
}
