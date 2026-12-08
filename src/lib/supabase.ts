import { createClient } from "@supabase/supabase-js";

import { config } from "@/lib/config";

export const supabase = createClient(
  config.supabaseUrl || "http://missing-supabase-url.invalid",
  config.supabaseAnonKey || "missing-anon-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // OTP codes are typed in, never delivered via URL.
      detectSessionInUrl: false,
    },
  },
);
