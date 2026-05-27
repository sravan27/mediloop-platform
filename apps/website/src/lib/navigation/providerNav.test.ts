import { describe, expect, it } from "vitest";
import {
  assertNoLegacyPartnerHashes,
  buildProviderNavItems,
  buildSupplierPortalLoginUrl,
  PROVIDER_GATEWAY_ROUTES,
  PUBLIC_PRODUCT_CATEGORY_IDS,
  SUPPLIER_PORTAL_RETURN_PATH,
} from "./providerNav";

describe("providerNav", () => {
  it("builds supplier portal login URL with returnTo (dashboard only)", () => {
    const url = buildSupplierPortalLoginUrl("http://localhost:3000");
    expect(url).toBe(
      `http://localhost:3000/login?intent=supplier&returnTo=${encodeURIComponent(SUPPLIER_PORTAL_RETURN_PATH)}`,
    );
    expect(url.startsWith("http://localhost:3000/login")).toBe(true);
  });

  it("For Providers menu uses gateway routes, not Solutions pages", () => {
    const items = buildProviderNavItems();
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain(PROVIDER_GATEWAY_ROUTES.becomePartner);
    expect(hrefs).toContain(PROVIDER_GATEWAY_ROUTES.supplierPortal);
    expect(hrefs).toContain(PROVIDER_GATEWAY_ROUTES.pharmacySolutions);
    expect(hrefs).toContain(PROVIDER_GATEWAY_ROUTES.clinicsHospitals);
    expect(hrefs).toContain(PROVIDER_GATEWAY_ROUTES.partnerProgram);
    expect(hrefs).not.toContain("#/for-pharmacists");
    expect(hrefs).not.toContain("#/for-organizations");
    expect(hrefs).not.toContain("#/for-providers");
    expect(hrefs.some((h) => h.includes("/login"))).toBe(false);
  });

  it("has five For Providers entries in gateway order", () => {
    const items = buildProviderNavItems();
    expect(items.map((i) => i.id)).toEqual([
      "become-partner",
      "supplier-portal",
      "pharmacy-solutions",
      "clinics-hospitals",
      "partner-program",
    ]);
  });

  it("nav links avoid legacy #/partner hashes", () => {
    assertNoLegacyPartnerHashes(buildProviderNavItems().map((i) => i.href));
  });

  it("public product categories exclude pharmacy-only B2B slot", () => {
    expect(PUBLIC_PRODUCT_CATEGORY_IDS).toEqual([
      "all",
      "parapharmacy",
      "wearables",
    ]);
    expect(PUBLIC_PRODUCT_CATEGORY_IDS).not.toContain("pharmacy");
  });
});
