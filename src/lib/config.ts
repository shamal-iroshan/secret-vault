/**
 * Runtime configuration.
 *
 * In Docker, `/env.js` is rendered from container env vars at startup and sets
 * `window.__APP_CONFIG__`. In local dev the committed `public/env.js` is empty,
 * so values fall back to Vite's `VITE_*` env vars (from `.env.local`).
 */

type RuntimeConfig = Partial<{
  supabaseUrl: string;
  supabaseAnonKey: string;
  allowedEmail: string;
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
  supabaseUrl: pick(runtime.supabaseUrl, env.VITE_SUPABASE_URL),
  supabaseAnonKey: pick(runtime.supabaseAnonKey, env.VITE_SUPABASE_ANON_KEY),
  /** Comma-separated list of emails allowed to use this vault. */
  allowedEmails: pick(runtime.allowedEmail, env.VITE_ALLOWED_EMAIL)
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
};

export function isEmailAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  // No allow-list configured: rely on the database's RLS policies alone.
  if (config.allowedEmails.length === 0) return true;
  return config.allowedEmails.includes(email.trim().toLowerCase());
}

export function missingConfig(): string[] {
  const missing: string[] = [];
  if (!config.supabaseUrl) missing.push("SUPABASE_URL");
  if (!config.supabaseAnonKey) missing.push("SUPABASE_ANON_KEY");
  return missing;
}

/** Local Supabase stack (`supabase start`): emails land in its mail catcher. */
export function isLocalSupabase(): boolean {
  try {
    const { hostname } = new URL(config.supabaseUrl);
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}
