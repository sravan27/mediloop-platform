import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("marketplace SEO routes", () => {
  it("exports robots rules and sitemap reference", () => {
    const rules = robots();
    expect(rules.sitemap).toContain("/sitemap.xml");
    expect(rules.rules).toMatchObject({ userAgent: "*" });
  });

  it("exports sitemap entries for core routes", async () => {
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/products"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/categories"))).toBe(true);
  });
});
