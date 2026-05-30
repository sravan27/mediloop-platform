export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

const URL_ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "VITE_SUPABASE_URL",
] as const;

const ANON_ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "VITE_SUPABASE_ANON_KEY",
] as const;

function readFirst(
  env: Record<string, string | undefined>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return "";
}

/** Resolve Supabase public credentials from Vite or Next.js env.
 *
 * **One shared Supabase auth project** serves both `developers.mediloop.com`
 * and `careers.mediloop.com`. Use the same `NEXT_PUBLIC_SUPABASE_URL` and
 * `NEXT_PUBLIC_SUPABASE_ANON_KEY` in both apps — do not create separate
 * Supabase projects per portal.
 *
 * The same Supabase user may sign into either app (developer, candidate, or
 * both). Sessions are per-origin (cookie on each subdomain); identity is shared.
 */
export function resolveSupabaseConfig(
  env: Record<string, string | undefined> = {},
): SupabasePublicConfig {
  const url = readFirst(env, URL_ENV_KEYS);
  const anonKey = readFirst(env, ANON_ENV_KEYS);
  return {
    url,
    anonKey,
    isConfigured: Boolean(url && anonKey),
  };
}
