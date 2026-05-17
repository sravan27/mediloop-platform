import { describe, expect, it } from "vitest";
import {
  canProductBeAddedToCart,
  canProductBePubliclyListed,
  isB2BOnly,
  isClinicalReferenceOnly,
  isPharmacyPrivateInventory,
  requiresPrescriptionFlow,
} from "./productGuards";
import type { BuyerEligibility } from "../types/domain";

const patientBuyer: BuyerEligibility = {
  isAuthenticated: true,
  roles: ["patient"],
  tenantTypes: ["personal_health"],
};

const pharmacyBuyer: BuyerEligibility = {
  isAuthenticated: true,
  roles: ["pharmacist"],
  tenantTypes: ["pharmacy"],
  activeTenantId: "pharmacy-tenant-1",
};

describe("requiresPrescriptionFlow", () => {
  it("returns true for prescription regulation types", () => {
    expect(requiresPrescriptionFlow("prescription_required")).toBe(true);
    expect(requiresPrescriptionFlow("secured_prescription_required")).toBe(true);
  });

  it("returns false for OTC and parapharmacy", () => {
    expect(requiresPrescriptionFlow("otc")).toBe(false);
    expect(requiresPrescriptionFlow("parapharmacy")).toBe(false);
  });
});

describe("visibility helpers", () => {
  it("identifies pharmacy private inventory", () => {
    expect(isPharmacyPrivateInventory("private_pharmacy_inventory")).toBe(true);
    expect(isPharmacyPrivateInventory("public_marketplace")).toBe(false);
  });

  it("identifies B2B catalogue", () => {
    expect(isB2BOnly("b2b_supplier_catalogue")).toBe(true);
    expect(isB2BOnly("public_marketplace")).toBe(false);
  });
});

describe("canProductBePubliclyListed", () => {
  it("allows OTC parapharmacy on public marketplace", () => {
    expect(
      canProductBePubliclyListed({
        visibility: "public_marketplace",
        regulationType: "parapharmacy",
      }),
    ).toBe(true);
  });

  it("blocks prescription products from public listing unless reference_only", () => {
    expect(
      canProductBePubliclyListed({
        visibility: "public_marketplace",
        regulationType: "prescription_required",
      }),
    ).toBe(false);
    expect(
      canProductBePubliclyListed({
        visibility: "public_marketplace",
        regulationType: "prescription_required",
        marketplaceDisplayMode: "reference_only",
      }),
    ).toBe(true);
  });

  it("blocks private pharmacy inventory from public listing", () => {
    expect(
      canProductBePubliclyListed({
        visibility: "private_pharmacy_inventory",
        regulationType: "otc",
      }),
    ).toBe(false);
  });
});

describe("isClinicalReferenceOnly", () => {
  it("treats prescription regulation and reference_only mode as non-purchasable", () => {
    expect(
      isClinicalReferenceOnly({
        visibility: "public_marketplace",
        regulationType: "prescription_required",
        marketplaceDisplayMode: "reference_only",
      }),
    ).toBe(true);
    expect(
      isClinicalReferenceOnly({
        visibility: "public_marketplace",
        regulationType: "wellness",
        marketplaceDisplayMode: "reference_only",
      }),
    ).toBe(true);
    expect(
      isClinicalReferenceOnly({
        visibility: "public_marketplace",
        regulationType: "parapharmacy",
        marketplaceDisplayMode: "purchasable",
      }),
    ).toBe(false);
  });
});

describe("canProductBeAddedToCart", () => {
  it("allows patients to add public OTC products", () => {
    expect(
      canProductBeAddedToCart(
        { visibility: "public_marketplace", regulationType: "wellness" },
        patientBuyer,
      ),
    ).toBe(true);
  });

  it("blocks prescription products for all buyers on marketplace", () => {
    expect(
      canProductBeAddedToCart(
        { visibility: "public_marketplace", regulationType: "prescription_required" },
        patientBuyer,
      ),
    ).toBe(false);
    expect(
      canProductBeAddedToCart(
        { visibility: "public_marketplace", regulationType: "secured_prescription_required" },
        pharmacyBuyer,
      ),
    ).toBe(false);
  });

  it("blocks pharmacy private inventory from cart", () => {
    expect(
      canProductBeAddedToCart(
        { visibility: "private_pharmacy_inventory", regulationType: "otc" },
        pharmacyBuyer,
      ),
    ).toBe(false);
  });

  it("allows B2B products only for pharmacy buyers", () => {
    expect(
      canProductBeAddedToCart(
        { visibility: "b2b_supplier_catalogue", regulationType: "otc" },
        patientBuyer,
      ),
    ).toBe(false);
    expect(
      canProductBeAddedToCart(
        { visibility: "b2b_supplier_catalogue", regulationType: "otc" },
        pharmacyBuyer,
      ),
    ).toBe(true);
  });

  it("requires pharmacy context for pharmacy_only public SKUs", () => {
    expect(
      canProductBeAddedToCart(
        { visibility: "public_marketplace", regulationType: "pharmacy_only" },
        patientBuyer,
      ),
    ).toBe(false);
    expect(
      canProductBeAddedToCart(
        { visibility: "public_marketplace", regulationType: "pharmacy_only" },
        pharmacyBuyer,
      ),
    ).toBe(false);
  });
});
