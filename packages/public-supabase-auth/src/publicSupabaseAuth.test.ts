import { describe, expect, it } from "vitest";
import {
  createSupabaseBrowserClient,
  resolveSupabaseConfig,
} from "./index";

describe("resolveSupabaseConfig", () => {
  it("reads NEXT_PUBLIC env vars", () => {
    const config = resolveSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });
    expect(config.isConfigured).toBe(true);
    expect(config.url).toBe("https://example.supabase.co");
  });

  it("falls back to VITE env vars", () => {
    const config = resolveSupabaseConfig({
      VITE_SUPABASE_URL: "https://vite.supabase.co",
      VITE_SUPABASE_ANON_KEY: "vite-anon",
    });
    expect(config.url).toBe("https://vite.supabase.co");
    expect(config.isConfigured).toBe(true);
  });

  it("is not configured when env missing", () => {
    expect(resolveSupabaseConfig({}).isConfigured).toBe(false);
  });

  it("uses one config for both public portals when env is shared", () => {
    const env = {
      NEXT_PUBLIC_SUPABASE_URL: "https://shared.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "shared-anon",
    };
    const developersConfig = resolveSupabaseConfig(env);
    const careersConfig = resolveSupabaseConfig(env);
    expect(developersConfig).toEqual(careersConfig);
    expect(developersConfig.isConfigured).toBe(true);
  });
});

describe("createSupabaseBrowserClient", () => {
  it("returns null when not configured", () => {
    expect(createSupabaseBrowserClient(resolveSupabaseConfig({}))).toBeNull();
  });
});
