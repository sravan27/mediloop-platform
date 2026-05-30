import { describe, expect, it } from "vitest";
import { isProtectedCandidatePath } from "./middleware";

describe("careers auth middleware", () => {
  it("treats /jobs as public", () => {
    expect(isProtectedCandidatePath("/jobs")).toBe(false);
    expect(isProtectedCandidatePath("/jobs/platform-engineer")).toBe(false);
  });

  it("protects candidate account and applications", () => {
    expect(isProtectedCandidatePath("/candidate/account")).toBe(true);
    expect(isProtectedCandidatePath("/candidate/applications")).toBe(true);
  });

  it("leaves login public", () => {
    expect(isProtectedCandidatePath("/login")).toBe(false);
  });
});
