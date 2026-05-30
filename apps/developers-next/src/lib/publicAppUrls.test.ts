import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  getDashboardHomeUrl,
  getDashboardLoginUrl,
  getDevelopersPortalLoginUrl,
  getWebsiteHomeUrl,
} from "./publicAppUrls";

describe("developers-next publicAppUrls", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses default website URL", () => {
    expect(getWebsiteHomeUrl()).toBe("http://localhost:3001");
  });

  it("uses default dashboard URL", () => {
    expect(getDashboardHomeUrl()).toBe("http://localhost:3000");
    expect(getDashboardLoginUrl()).toBe("http://localhost:3000/login");
  });

  it("uses configured URLs from NEXT_PUBLIC env", () => {
    vi.stubEnv("NEXT_PUBLIC_MEDILOOP_WEBSITE_URL", "https://mediloop.com");
    vi.stubEnv("NEXT_PUBLIC_MEDILOOP_DASHBOARD_URL", "https://app.mediloop.com");
    expect(getWebsiteHomeUrl()).toBe("https://mediloop.com");
    expect(getDashboardHomeUrl()).toBe("https://app.mediloop.com");
  });

  it("developer login placeholder stays on developers origin", () => {
    expect(getDevelopersPortalLoginUrl()).toBe("http://localhost:3003/login");
  });
});
