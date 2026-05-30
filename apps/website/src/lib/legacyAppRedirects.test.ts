import { describe, expect, it } from "vitest";
import {
  getCareersAppUrlForWebsitePath,
  getDevelopersAppUrlForWebsitePath,
} from "./legacyAppRedirects";
import { resetWebsitePublicAppUrlsCache } from "./publicAppUrls";

describe("legacyAppRedirects", () => {
  it("maps developers website paths to developers app", () => {
    resetWebsitePublicAppUrlsCache();
    expect(getDevelopersAppUrlForWebsitePath("/developers")).toBe(
      "http://localhost:3003/docs",
    );
    expect(getDevelopersAppUrlForWebsitePath("/developers/supplier-api")).toBe(
      "http://localhost:3003/docs/supplier-api",
    );
  });

  it("maps careers website paths to careers app", () => {
    resetWebsitePublicAppUrlsCache();
    expect(getCareersAppUrlForWebsitePath("/careers")).toBe("http://localhost:3005");
    expect(getCareersAppUrlForWebsitePath("/jobs/platform-engineer")).toBe(
      "http://localhost:3005/jobs/platform-engineer",
    );
  });
});
