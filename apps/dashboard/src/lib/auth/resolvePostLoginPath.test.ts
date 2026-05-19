import { describe, expect, it } from "vitest";
import {
  buildLoginPathWithReturnTo,
  isSafeInternalReturnTo,
  resolvePostLoginPath,
} from "./resolvePostLoginPath";

describe("isSafeInternalReturnTo", () => {
  it("accepts internal dashboard paths", () => {
    expect(isSafeInternalReturnTo("/supplier/orders")).toBe(true);
    expect(isSafeInternalReturnTo("/dashboard")).toBe(true);
    expect(isSafeInternalReturnTo("/doctor/doctor-dashboard")).toBe(true);
  });

  it("rejects external URLs", () => {
    expect(isSafeInternalReturnTo("https://evil.example/phish")).toBe(false);
    expect(isSafeInternalReturnTo("//evil.example/path")).toBe(false);
  });

  it("rejects javascript URLs", () => {
    expect(isSafeInternalReturnTo("javascript:alert(1)")).toBe(false);
    expect(isSafeInternalReturnTo("/login?x=javascript:alert(1)")).toBe(false);
  });
});

describe("resolvePostLoginPath", () => {
  it("honors safe returnTo=/supplier/orders for supplier roles", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "supplier_admin",
      }),
    ).toBe("/supplier/orders");
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "supplier_staff",
      }),
    ).toBe("/supplier/orders");
  });

  it("rejects external returnTo and falls back to role landing", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "https://evil.example",
        role: "supplier_admin",
      }),
    ).toBe("/supplier/orders");
    expect(
      resolvePostLoginPath({
        returnTo: "https://evil.example",
        role: "doctor",
      }),
    ).toBe("/doctor/doctor-dashboard");
  });

  it("rejects javascript returnTo", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "javascript:alert(1)",
        role: "supplier_admin",
      }),
    ).toBe("/supplier/orders");
  });

  it("falls back to role landing when returnTo is omitted", () => {
    expect(resolvePostLoginPath({ role: "pharmacist" })).toBe("/dashboard");
    expect(resolvePostLoginPath({ role: "supplier_admin" })).toBe(
      "/supplier/orders",
    );
    expect(resolvePostLoginPath({ role: "patient" })).toBe("/dashboard");
  });

  it("blocks non-supplier roles from supplier returnTo", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "doctor",
      }),
    ).toBe("/doctor/doctor-dashboard");
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/products",
        role: "pharmacist",
      }),
    ).toBe("/dashboard");
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "patient",
      }),
    ).toBe("/dashboard");
  });
});

describe("buildLoginPathWithReturnTo", () => {
  it("encodes safe intended paths", () => {
    expect(buildLoginPathWithReturnTo("/supplier/orders")).toBe(
      "/login?returnTo=%2Fsupplier%2Forders",
    );
  });

  it("omits returnTo for unsafe paths", () => {
    expect(buildLoginPathWithReturnTo("https://evil.example")).toBe("/login");
  });
});
