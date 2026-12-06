/**
 * Runtime configuration.
 *
 * In Docker, `/env.js` is rendered from container env vars at startup and sets
 * `window.__APP_CONFIG__`. In local dev the committed `public/env.js` is empty,
 * so values fall back to Vite's `VITE_*` env vars (from `.env.local`).
 */

type RuntimeConfig = Partial<{
  firebaseApiKey: string;
  firebaseAuthDomain: string;
  firebaseProjectId: string;
  firebaseAppId: string;
  allowedEmail: string;
  useEmulators: string;
  emulatorHost: string;
}>;

declare global {
  interface Window {
    __APP_CONFIG__?: RuntimeConfig;
  }
}

const runtime: RuntimeConfig =
  typeof window !== "undefined" ? (window.__APP_CONFIG__ ?? {}) : {};
const env = import.meta.env;

/** Ignore empty values and un-substituted `${VAR}` placeholders. */
function pick(...values: Array<string | undefined>): string {
  for (const value of values) {
    if (value && value.trim() && !value.startsWith("${")) return value.trim();
  }
  return "";
}

export const config = {
  firebaseApiKey: pick(runtime.firebaseApiKey, env.VITE_FIREBASE_API_KEY),
  firebaseAuthDomain: pick(
    runtime.firebaseAuthDomain,
    env.VITE_FIREBASE_AUTH_DOMAIN,
  ),
  firebaseProjectId: pick(
    runtime.firebaseProjectId,
    env.VITE_FIREBASE_PROJECT_ID,
  ),
  firebaseAppId: pick(runtime.firebaseAppId, env.VITE_FIREBASE_APP_ID),
  /** Comma-separated list of emails allowed to use this vault. */
  allowedEmails: pick(runtime.allowedEmail, env.VITE_ALLOWED_EMAIL)
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
  useEmulators:
    pick(runtime.useEmulators, env.VITE_USE_EMULATORS).toLowerCase() ===
    "true",
  emulatorHost: pick(runtime.emulatorHost, env.VITE_EMULATOR_HOST) ||
    "localhost",
};

export function isEmailAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  // No allow-list configured: rely on Firestore rules alone.
  if (config.allowedEmails.length === 0) return true;
  return config.allowedEmails.includes(email.trim().toLowerCase());
}

export function missingConfig(): string[] {
  const missing: string[] = [];
  if (!config.firebaseApiKey) missing.push("FIREBASE_API_KEY");
  if (!config.firebaseAuthDomain) missing.push("FIREBASE_AUTH_DOMAIN");
  if (!config.firebaseProjectId) missing.push("FIREBASE_PROJECT_ID");
  return missing;
}
