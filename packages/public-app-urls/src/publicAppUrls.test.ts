import { describe, expect, it } from "vitest";
import {
  careersHomeUrl,
  careersLoginUrl,
  dashboardUrl,
  developersDocsUrl,
  developersLoginUrl,
  marketplaceHomeUrl,
  marketplaceProductsUrl,
  marketplaceProductUrl,
  resolvePublicAppUrls,
} from "./resolve";

describe("resolvePublicAppUrls", () => {
  it("uses defaults when env is empty", () => {
    const urls = resolvePublicAppUrls({});
    expect(urls.website).toBe("http://localhost:3001");
    expect(urls.dashboard).toBe("http://localhost:3000");
    expect(urls.developers).toBe("http://localhost:3003");
  });

  it("reads VITE_MEDILOOP_* overrides", () => {
    const urls = resolvePublicAppUrls({
      VITE_MEDILOOP_DEVELOPERS_URL: "https://developers.mediloop.com/",
      VITE_MEDILOOP_DASHBOARD_URL: "https://app.mediloop.com",
    });
    expect(urls.developers).toBe("https://developers.mediloop.com");
    expect(urls.dashboard).toBe("https://app.mediloop.com");
  });

  it("reads NEXT_PUBLIC_MEDILOOP_* overrides", () => {
    const urls = resolvePublicAppUrls({
      NEXT_PUBLIC_MEDILOOP_WEBSITE_URL: "https://mediloop.com",
    });
    expect(urls.website).toBe("https://mediloop.com");
  });

  it("supports legacy VITE_DASHBOARD_URL", () => {
    const urls = resolvePublicAppUrls({
      VITE_DASHBOARD_URL: "http://localhost:3999",
    });
    expect(urls.dashboard).toBe("http://localhost:3999");
  });
});

describe("cross-app link helpers", () => {
  const defaults = resolvePublicAppUrls({});

  it("marketplace uses dedicated app by default", () => {
    expect(marketplaceHomeUrl(defaults)).toBe("http://localhost:3004");
    expect(marketplaceProductsUrl(defaults)).toBe("http://localhost:3004/products");
    expect(marketplaceProductUrl(defaults, "listing-123")).toBe(
      "http://localhost:3004/products/listing-123",
    );
  });

  it("marketplace falls back to website hash route when co-hosted", () => {
    const urls = resolvePublicAppUrls({
      VITE_MEDILOOP_MARKETPLACE_URL: "http://localhost:3001",
      VITE_MEDILOOP_WEBSITE_URL: "http://localhost:3001",
    });
    expect(marketplaceHomeUrl(urls)).toBe("http://localhost:3001/#/products");
    expect(marketplaceProductsUrl(urls)).toBe("http://localhost:3001/#/products");
  });

  it("careers uses dedicated app by default", () => {
    expect(careersHomeUrl(defaults)).toBe("http://localhost:3005");
  });

  it("careers login URL", () => {
    expect(careersLoginUrl(defaults)).toBe("http://localhost:3005/login");
  });

  it("developers supplier API docs URL", () => {
    expect(developersDocsUrl(defaults)).toBe(
      "http://localhost:3003/docs/supplier-api",
    );
  });

  it("dashboard login path", () => {
    expect(dashboardUrl(defaults, "/login")).toBe("http://localhost:3000/login");
  });

  it("developers login placeholder", () => {
    expect(developersLoginUrl(defaults)).toBe("http://localhost:3003/login");
  });

  it("uses dedicated marketplace app when configured", () => {
    const urls = resolvePublicAppUrls({
      VITE_MEDILOOP_MARKETPLACE_URL: "http://localhost:3004",
      VITE_MEDILOOP_WEBSITE_URL: "http://localhost:3001",
    });
    expect(marketplaceHomeUrl(urls)).toBe("http://localhost:3004");
  });
});
