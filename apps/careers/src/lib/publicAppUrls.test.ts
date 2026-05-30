import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  getCareersLoginUrl,
  getDevelopersHomeUrl,
  getWebsiteHomeUrl,
} from "./publicAppUrls";

describe("careers publicAppUrls", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses default website URL", () => {
    expect(getWebsiteHomeUrl()).toBe("http://localhost:3001");
  });

  it("uses default developers URL", () => {
    expect(getDevelopersHomeUrl()).toBe("http://localhost:3003");
  });

  it("resolves careers login URL on careers origin", () => {
    expect(getCareersLoginUrl()).toBe("http://localhost:3005/login");
  });
});
