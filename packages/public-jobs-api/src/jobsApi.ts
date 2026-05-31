import { resolveJobsApiConfig, type JobsApiConfig } from "./config";
import type { JobFilters, PublicJob } from "./types";

export type JobsApiClientOptions = {
  config?: JobsApiConfig;
  env?: Record<string, string | undefined>;
  signal?: AbortSignal;
};

function getConfig(options: JobsApiClientOptions): JobsApiConfig {
  return options.config ?? resolveJobsApiConfig(options.env);
}

async function jobsFetch<T>(
  config: JobsApiConfig,
  path: string,
  init?: RequestInit,
): Promise<T> {
  if (!config.isConfigured) {
    throw new Error("Jobs API is not configured (Supabase URL + anon key required)");
  }

  const response = await fetch(`${config.jobsApiBase}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.anonKey}`,
      ...(init?.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error ?? `Jobs API ${response.status}`);
  }

  return data;
}

export async function fetchPublicJobs(
  filters: JobFilters = {},
  options: JobsApiClientOptions = {},
): Promise<{ success: boolean; jobs: PublicJob[]; error?: string }> {
  const config = getConfig(options);
  if (!config.isConfigured) {
    return { success: false, jobs: [], error: "Jobs API not configured" };
  }

  try {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        params.append(key, String(value));
      }
    });

    const query = params.toString();
    const data = await jobsFetch<{ success: boolean; jobs: PublicJob[]; error?: string }>(
      config,
      query ? `?${query}` : "",
      { signal: options.signal },
    );

    return {
      success: data.success !== false,
      jobs: data.jobs ?? [],
      error: data.error,
    };
  } catch (error) {
    if (options.signal?.aborted) {
      return { success: false, jobs: [], error: "Request aborted" };
    }
    return {
      success: false,
      jobs: [],
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export async function fetchPublicJobById(
  jobId: string,
  options: JobsApiClientOptions = {},
): Promise<{ success: boolean; job?: PublicJob; error?: string }> {
  const config = getConfig(options);
  if (!config.isConfigured) {
    return { success: false, error: "Jobs API not configured" };
  }

  try {
    const data = await jobsFetch<{ success: boolean; job?: PublicJob; error?: string }>(
      config,
      `/${encodeURIComponent(jobId)}`,
      { signal: options.signal },
    );
    return data;
  } catch (error) {
    if (options.signal?.aborted) {
      return { success: false, error: "Request aborted" };
    }
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
