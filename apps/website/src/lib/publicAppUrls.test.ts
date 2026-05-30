import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  getCareersHomeUrl,
  getDashboardLoginUrl,
  getDevelopersSupplierApiDocsUrl,
  getMarketplaceHomeUrl,
  resetWebsitePublicAppUrlsCache,
} from "./publicAppUrls";

describe("website publicAppUrls", () => {
  beforeEach(() => {
    resetWebsitePublicAppUrlsCache();
    vi.stubEnv("VITE_MEDILOOP_DEVELOPERS_URL", "");
    vi.stubEnv("VITE_MEDILOOP_DASHBOARD_URL", "");
    vi.stubEnv("VITE_MEDILOOP_WEBSITE_URL", "");
    vi.stubEnv("VITE_MEDILOOP_MARKETPLACE_URL", "");
    vi.stubEnv("VITE_MEDILOOP_CAREERS_URL", "");
    vi.stubEnv("VITE_DASHBOARD_URL", "");
  });

  it("uses default developers docs URL", () => {
    expect(getDevelopersSupplierApiDocsUrl()).toBe(
      "http://localhost:3003/docs/supplier-api",
    );
  });

  it("uses configured developers URL", () => {
    vi.stubEnv("VITE_MEDILOOP_DEVELOPERS_URL", "https://developers.example.test");
    resetWebsitePublicAppUrlsCache();
    expect(getDevelopersSupplierApiDocsUrl()).toBe(
      "https://developers.example.test/docs/supplier-api",
    );
  });

  it("uses default dashboard login URL", () => {
    expect(getDashboardLoginUrl()).toBe("http://localhost:3000/login");
  });

  it("uses marketplace website fallback", () => {
    expect(getMarketplaceHomeUrl()).toBe("http://localhost:3001/#/products");
  });

  it("uses careers website fallback", () => {
    expect(getCareersHomeUrl()).toBe("http://localhost:3001/#/careers");
  });
});
