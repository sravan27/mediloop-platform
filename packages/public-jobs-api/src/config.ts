const SUPABASE_URL_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "VITE_SUPABASE_URL",
] as const;

const SUPABASE_ANON_KEYS = [
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "VITE_SUPABASE_ANON_KEY",
] as const;

const JOBS_API_BASE_KEYS = [
  "NEXT_PUBLIC_JOBS_API_BASE",
  "VITE_JOBS_API_BASE",
] as const;

const RECRUITMENT_API_BASE_KEYS = [
  "NEXT_PUBLIC_RECRUITMENT_API_BASE",
  "VITE_RECRUITMENT_API_BASE",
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

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export interface JobsApiConfig {
  jobsApiBase: string;
  recruitmentApiBase: string;
  anonKey: string;
  isConfigured: boolean;
}

/** Same Supabase edge function paths as apps/website jobs + recruitment APIs. */
export function resolveJobsApiConfig(
  env: Record<string, string | undefined> = {},
): JobsApiConfig {
  const supabaseUrl = stripTrailingSlash(readFirst(env, SUPABASE_URL_KEYS));
  const anonKey = readFirst(env, SUPABASE_ANON_KEYS);
  const jobsOverride = stripTrailingSlash(readFirst(env, JOBS_API_BASE_KEYS));
  const recruitmentOverride = stripTrailingSlash(
    readFirst(env, RECRUITMENT_API_BASE_KEYS),
  );

  const functionPrefix = supabaseUrl
    ? `${supabaseUrl}/functions/v1/make-server-0d065801`
    : "";

  const jobsApiBase =
    jobsOverride || (functionPrefix ? `${functionPrefix}/jobs` : "");
  const recruitmentApiBase =
    recruitmentOverride ||
    (functionPrefix ? `${functionPrefix}/recruitment` : "");

  return {
    jobsApiBase,
    recruitmentApiBase,
    anonKey,
    isConfigured: Boolean(jobsApiBase && anonKey),
  };
}
