import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Legacy Supabase client.
 *
 * Auth no longer touches this — login / signup / verify / session refresh /
 * profile / password-reset all flow through `authClient` + `authClientV2` and
 * the Neon-backed `/api/auth/*` endpoints. The client is still exported here
 * because ~60 non-auth modules (settings, products, loyalty, address,
 * activity, …) still call `supabase.from(...)`. Those will be migrated to the
 * Neon API in their own slices.
 *
 * Prefer the env vars; the inline fallbacks exist so a missing `.env` does
 * not hard-fail the whole app at import time during development.
 */
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://hrrlefgnhkbzuwyklejj.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhycmxlZmduaGtienV3eWtsZWpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzUyNTk4MDgsImV4cCI6MjA1MDgzNTgwOH0.U2ErpuuwTRYq6DryXR1VbFWGiTUcTnRReeS0oiSSP9U";

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
