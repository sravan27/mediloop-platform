import { resolveJobsApiConfig } from "@mediloop/public-jobs-api";

const SUPABASE_URL_KEYS = ["NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL"] as const;

function readSupabaseUrl(env: Record<string, string | undefined>): string {
  for (const key of SUPABASE_URL_KEYS) {
    const value = env[key]?.trim();
    if (value) return value.replace(/\/+$/, "");
  }
  return "";
}

/** Same edge-function base as apps/website JobApplicationForm draft + recruitment APIs. */
export function getEdgeFunctionApiUrl(
  path: string,
  env: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >,
): string {
  const supabaseUrl = readSupabaseUrl(env);
  if (!supabaseUrl) {
    throw new Error("Supabase URL is not configured");
  }
  return `${supabaseUrl}/functions/v1/make-server-0d065801${path}`;
}

export function getJobsApiHeaders(
  env: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >,
): Record<string, string> {
  const config = resolveJobsApiConfig(env);
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.anonKey}`,
  };
}
