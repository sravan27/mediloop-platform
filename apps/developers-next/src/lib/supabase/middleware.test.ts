import { describe, expect, it } from "vitest";
import { isProtectedPath } from "./middleware";

describe("developers-next auth middleware", () => {
  it("treats /docs as public", () => {
    expect(isProtectedPath("/docs")).toBe(false);
    expect(isProtectedPath("/docs/supplier-api")).toBe(false);
  });

  it("protects /console and /account", () => {
    expect(isProtectedPath("/console")).toBe(true);
    expect(isProtectedPath("/account")).toBe(true);
    expect(isProtectedPath("/account/settings")).toBe(true);
  });

  it("leaves login and auth callback public", () => {
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/auth/callback")).toBe(false);
  });
});
