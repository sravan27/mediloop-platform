import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { resolveSupabaseConfig } from "@mediloop/public-supabase-auth";

type CookieToSet = {
  name: string;
  value: string;
  options?: Parameters<Awaited<ReturnType<typeof cookies>>["set"]>[2];
};
export async function createClient() {
  const config = resolveSupabaseConfig(process.env as Record<string, string>);
  if (!config.isConfigured) {
    throw new Error("Supabase is not configured for this app.");
  }

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component — middleware handles refresh.
        }
      },
    },
  });
}

export function isSupabaseConfigured(): boolean {
  return resolveSupabaseConfig(process.env as Record<string, string>)
    .isConfigured;
}
