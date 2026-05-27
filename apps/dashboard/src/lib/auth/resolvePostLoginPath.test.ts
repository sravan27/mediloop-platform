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

const supplierMembership = {
  membership_id: "m-sup",
  tenant_id: "t-sup",
  role: "supplier_admin",
  status: "active",
  is_active: true,
  is_default: false,
  tenant: { id: "t-sup", name: "Acme Wholesale", tenant_type: "supplier" },
};

describe("resolvePostLoginPath", () => {
  it("honors safe returnTo=/supplier/orders when supplier workspace exists", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "supplier_admin",
        memberships: [supplierMembership],
      }),
    ).toBe("/supplier/orders");
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "supplier_staff",
        memberships: [{ ...supplierMembership, role: "supplier_staff" }],
      }),
    ).toBe("/supplier/orders");
  });

  it("rejects external returnTo and falls back to role landing", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "https://evil.example",
        role: "supplier_admin",
        memberships: [supplierMembership],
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
        memberships: [supplierMembership],
      }),
    ).toBe("/supplier/orders");
  });

  it("falls back to role landing when returnTo is omitted", () => {
    expect(resolvePostLoginPath({ role: "pharmacist" })).toBe("/dashboard");
    expect(
      resolvePostLoginPath({
        role: "supplier_admin",
        memberships: [supplierMembership],
      }),
    ).toBe("/supplier/orders");
    expect(resolvePostLoginPath({ role: "patient" })).toBe("/dashboard");
  });

  it("keeps patient JWT on patient dashboard even with delivery membership", () => {
    expect(
      resolvePostLoginPath({
        role: "patient",
        memberships: [
          {
            membership_id: "m-del",
            tenant_id: "t-del",
            role: "delivery_courier",
            status: "active",
            is_active: true,
            is_default: false,
            tenant: { id: "t-del", name: "Courier Co", tenant_type: "delivery_partner" },
          },
        ],
      }),
    ).toBe("/dashboard");
  });

  it("lands on delivery orders when JWT is delivery and active context matches", () => {
    expect(
      resolvePostLoginPath({
        role: "delivery_dispatcher",
        activeContext: { membershipId: "m-del", tenantId: "t-del" },
        memberships: [
          {
            membership_id: "m-del",
            tenant_id: "t-del",
            role: "delivery_dispatcher",
            status: "active",
            is_active: true,
            is_default: true,
            tenant: { id: "t-del", name: "Courier Co", tenant_type: "delivery_partner" },
          },
        ],
      }),
    ).toBe("/delivery/orders");
  });

  it("blocks non-delivery roles from delivery returnTo", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/delivery/orders",
        role: "doctor",
      }),
    ).toBe("/doctor/doctor-dashboard");
  });

  it("blocks non-supplier roles from supplier returnTo without membership", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "doctor",
        memberships: [],
      }),
    ).toBe("/supplier/access-denied");
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/products",
        role: "pharmacist",
        memberships: [],
      }),
    ).toBe("/supplier/access-denied");
  });

  it("intent=supplier lands on supplier dashboard when membership exists", () => {
    expect(
      resolvePostLoginPath({
        intent: "supplier",
        role: "doctor",
        memberships: [
          {
            membership_id: "m-sup",
            tenant_id: "t-sup",
            role: "supplier_admin",
            status: "active",
            is_active: true,
            is_default: false,
            tenant: { id: "t-sup", name: "Acme Wholesale", tenant_type: "supplier" },
          },
        ],
      }),
    ).toBe("/supplier/orders");
  });

  it("intent=supplier without membership shows access denied", () => {
    expect(
      resolvePostLoginPath({
        intent: "supplier",
        role: "doctor",
        memberships: [],
      }),
    ).toBe("/supplier/access-denied");
  });

  it("supplier-like JWT without supplier workspace still shows access denied", () => {
    expect(
      resolvePostLoginPath({
        returnTo: "/supplier/orders",
        role: "supplier_admin",
        memberships: [],
      }),
    ).toBe("/supplier/access-denied");
  });

  it("stale doctor JWT does not override supplier intent when membership exists", () => {
    expect(
      resolvePostLoginPath({
        intent: "supplier",
        returnTo: "/supplier/orders",
        role: "doctor",
        memberships: [
          {
            membership_id: "m-sup",
            tenant_id: "t-sup",
            role: "supplier_staff",
            status: "active",
            is_active: true,
            is_default: false,
            tenant: { id: "t-sup", name: "Acme", tenant_type: "supplier" },
          },
        ],
      }),
    ).toBe("/supplier/orders");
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
