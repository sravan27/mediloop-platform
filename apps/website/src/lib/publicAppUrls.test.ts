import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  getCareersHomeUrl,
  getCareersLoginUrl,
  getDashboardLoginUrl,
  getDevelopersLoginUrl,
  getDevelopersSupplierApiDocsUrl,
  getMarketplaceHomeUrl,
  getMarketplaceProductsUrl,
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

  it("uses careers app URL when configured separately", () => {
    expect(getCareersHomeUrl()).toBe("http://localhost:3005");
  });

  it("uses developers and careers login URLs", () => {
    expect(getDevelopersLoginUrl()).toBe("http://localhost:3003/login");
    expect(getCareersLoginUrl()).toBe("http://localhost:3005/login");
  });

  it("uses default marketplace products URL", () => {
    expect(getMarketplaceHomeUrl()).toBe("http://localhost:3004");
    expect(getMarketplaceProductsUrl()).toBe("http://localhost:3004/products");
  });

  it("uses careers website fallback", () => {
    expect(getCareersHomeUrl()).toBe("http://localhost:3005");
  });
});
