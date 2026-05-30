import { createBrowserClient } from "@supabase/ssr";
import { resolveSupabaseConfig } from "@mediloop/public-supabase-auth";

export function createClient() {
  const config = resolveSupabaseConfig(process.env as Record<string, string>);
  if (!config.isConfigured) {
    throw new Error("Supabase is not configured for this app.");
  }
  return createBrowserClient(config.url, config.anonKey);
}

export function isSupabaseConfigured(): boolean {
  return resolveSupabaseConfig(process.env as Record<string, string>)
    .isConfigured;
}
