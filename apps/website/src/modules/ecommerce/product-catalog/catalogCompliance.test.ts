import { describe, expect, it } from "vitest";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  complianceNoticeIsSafeCopy,
  DEFAULT_PATIENT_BUYER,
  filterPublicCatalogProducts,
  FORBIDDEN_MARKETPLACE_UI_PHRASES,
  getCatalogComplianceState,
  normalizeCatalogProduct,
  PRESCRIPTION_REFERENCE_COPY,
} from "./catalogCompliance";
import { canProductBeAddedToCart } from "../compliance/productGuards";

const publicPurchasable = normalizeCatalogProduct({
  id: "otc-1",
  name: "Vitamin C",
  description: "OTC supplement",
  price: 9.99,
  image: "https://example.com/vc.jpg",
  category: "parapharmacy",
  type: "Vitamins",
  brand: "VitaPlus",
  stock: 50,
  regulationType: "wellness",
  visibility: "public_marketplace",
  marketplaceDisplayMode: "purchasable",
});

const rxReference = CATALOG_COMPLIANCE_FIXTURES.find((p) => p.id === "rx-ref-amoxicillin")!;
const securedRx = CATALOG_COMPLIANCE_FIXTURES.find((p) => p.id === "rx-secured-morphine")!;
const privateStock = CATALOG_COMPLIANCE_FIXTURES.find((p) => p.id === "internal-pharmacy-stock")!;
const b2bOnly = CATALOG_COMPLIANCE_FIXTURES.find((p) => p.id === "b2b-supplier-paracetamol")!;

describe("filterPublicCatalogProducts", () => {
  it("includes public purchasable and Rx reference-only rows", () => {
    const listed = filterPublicCatalogProducts([
      publicPurchasable,
      rxReference,
      securedRx,
      privateStock,
      b2bOnly,
    ]);
    const ids = listed.map((p) => p.id);
    expect(ids).toContain("otc-1");
    expect(ids).toContain("rx-ref-amoxicillin");
    expect(ids).toContain("rx-secured-morphine");
    expect(ids).not.toContain("internal-pharmacy-stock");
    expect(ids).not.toContain("b2b-supplier-paracetamol");
  });
});

describe("getCatalogComplianceState", () => {
  it("allows add-to-cart for public purchasable products", () => {
    const state = getCatalogComplianceState(publicPurchasable);
    expect(state.isPubliclyListed).toBe(true);
    expect(state.canAddToCart).toBe(true);
    expect(state.showPrescriptionNotice).toBe(false);
  });

  it("shows Rx reference on marketplace but blocks cart", () => {
    const state = getCatalogComplianceState(rxReference);
    expect(state.isPubliclyListed).toBe(true);
    expect(state.canAddToCart).toBe(false);
    expect(state.isReferenceOnly).toBe(true);
    expect(state.showPrescriptionNotice).toBe(true);
  });

  it("blocks secured Rx from cart", () => {
    const state = getCatalogComplianceState(securedRx);
    expect(state.isPubliclyListed).toBe(true);
    expect(state.canAddToCart).toBe(false);
    expect(state.requiresPrescription).toBe(true);
  });

  it("excludes private pharmacy inventory from public listing", () => {
    const state = getCatalogComplianceState(privateStock);
    expect(state.isPubliclyListed).toBe(false);
    expect(state.canAddToCart).toBe(false);
  });

  it("excludes B2B catalogue from public patient marketplace", () => {
    const state = getCatalogComplianceState(b2bOnly);
    expect(state.isPubliclyListed).toBe(false);
    expect(
      canProductBeAddedToCart(
        {
          visibility: "b2b_supplier_catalogue",
          regulationType: "otc",
        },
        DEFAULT_PATIENT_BUYER,
      ),
    ).toBe(false);
  });
});

describe("prescription reference copy", () => {
  it("uses required workflow wording", () => {
    expect(PRESCRIPTION_REFERENCE_COPY).toContain("Prescription-only reference");
    expect(PRESCRIPTION_REFERENCE_COPY).toContain("signed prescription");
    expect(PRESCRIPTION_REFERENCE_COPY).toContain("pharmacy workflow");
  });

  it("does not include fake official QR / prescription checkout copy", () => {
    expect(complianceNoticeIsSafeCopy()).toBe(true);
    const lower = PRESCRIPTION_REFERENCE_COPY.toLowerCase();
    for (const phrase of FORBIDDEN_MARKETPLACE_UI_PHRASES) {
      expect(lower).not.toContain(phrase);
    }
  });
});
