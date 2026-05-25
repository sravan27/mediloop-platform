import { afterEach, describe, expect, it, vi } from "vitest";
import { getWebsiteHomeUrl } from "./websiteHomeUrl";

describe("getWebsiteHomeUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses VITE_WEBSITE_URL when set", () => {
    vi.stubEnv("VITE_WEBSITE_URL", "https://marketing.example");
    expect(getWebsiteHomeUrl()).toBe("https://marketing.example/");
  });

  it("defaults to localhost:3001 in dev without env", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("VITE_WEBSITE_URL", "");
    expect(getWebsiteHomeUrl()).toBe("http://localhost:3001/");
  });

  it("defaults to production marketing domain outside dev", () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_WEBSITE_URL", "");
    expect(getWebsiteHomeUrl()).toBe("https://www.mediloop.com/");
  });
});
