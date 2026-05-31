import { describe, expect, it } from "vitest";
import { resolveJobsApiConfig } from "./config";

describe("resolveJobsApiConfig", () => {
  it("builds jobs and recruitment URLs from Supabase env", () => {
    const config = resolveJobsApiConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });

    expect(config.isConfigured).toBe(true);
    expect(config.jobsApiBase).toBe(
      "https://example.supabase.co/functions/v1/make-server-0d065801/jobs",
    );
    expect(config.recruitmentApiBase).toBe(
      "https://example.supabase.co/functions/v1/make-server-0d065801/recruitment",
    );
    expect(config.anonKey).toBe("anon-key");
  });

  it("returns not configured when credentials missing", () => {
    const config = resolveJobsApiConfig({});
    expect(config.isConfigured).toBe(false);
  });
});
