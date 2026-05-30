import { describe, expect, it } from "vitest";
import {
  careersAppUrlForLegacyWebsitePath,
  developersAppUrlForLegacyWebsitePath,
  legacyCareersWebsitePathToCareersPath,
  legacyDeveloperWebsitePathToDocsPath,
} from "./legacyRoutes";
import { DEFAULT_PUBLIC_APP_URLS } from "./resolve";

const urls = { ...DEFAULT_PUBLIC_APP_URLS };

describe("legacyDeveloperWebsitePathToDocsPath", () => {
  it("maps overview", () => {
    expect(legacyDeveloperWebsitePathToDocsPath("/developers")).toBe("/docs");
  });

  it("maps authentication to supplier-api path", () => {
    expect(legacyDeveloperWebsitePathToDocsPath("/developers/authentication")).toBe(
      "/docs/supplier-api/authentication",
    );
  });

  it("maps nested supplier API docs", () => {
    expect(
      legacyDeveloperWebsitePathToDocsPath("/developers/supplier-api/marketplace-publishing"),
    ).toBe("/docs/supplier-api/marketplace-publishing");
  });
});

describe("developersAppUrlForLegacyWebsitePath", () => {
  it("builds developers app URL", () => {
    expect(developersAppUrlForLegacyWebsitePath(urls, "/developers/changelog")).toBe(
      "http://localhost:3003/docs/changelog",
    );
  });
});

describe("legacyCareersWebsitePathToCareersPath", () => {
  it("maps careers home", () => {
    expect(legacyCareersWebsitePathToCareersPath("/careers")).toBe("/");
  });

  it("maps job detail by id/slug", () => {
    expect(legacyCareersWebsitePathToCareersPath("/jobs/platform-engineer")).toBe(
      "/jobs/platform-engineer",
    );
  });
});

describe("careersAppUrlForLegacyWebsitePath", () => {
  it("builds careers app URL", () => {
    expect(careersAppUrlForLegacyWebsitePath(urls, "/careers")).toBe(
      "http://localhost:3005",
    );
    expect(careersAppUrlForLegacyWebsitePath(urls, "/jobs/platform-engineer")).toBe(
      "http://localhost:3005/jobs/platform-engineer",
    );
  });
});
