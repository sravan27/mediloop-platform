import { describe, expect, it } from "vitest";
import { mapMarketplaceProductToPresentation } from "./marketplaceProductPresentationAdapter";
import type { ApiPharmacyMarketplaceProduct } from "@/services/pharmacyMarketplaceProductsApi";

const base: ApiPharmacyMarketplaceProduct = {
  stockItemId: "11111111-1111-4111-8111-111111111111",
  listingId: null,
  medicationCode: "123",
  medicationCodeSystem: "CIP",
  medicationName: "Test cream",
  medicationCatalogId: null,
  catalogDisplayName: null,
  quantityAvailable: 3,
  reorderThreshold: 5,
  availabilityStatus: "in_stock",
  isLowStock: true,
  salePrice: 8.5,
  regulatoryType: "cosmetic",
  publicTitle: "Public cream",
  publicSubtitle: "Gentle",
  publicDescription: null,
  publicPrice: "9.99",
  imageUrl: null,
  categoryLabel: "Cosmetics",
  isPubliclyVisible: true,
  status: "published",
  visibility: "public",
  complianceStatus: "eligible",
  hasListing: true,
  isParapharmacy: false,
};

describe("marketplaceProductPresentationAdapter", () => {
  it("maps visible OTC-style product with price and low stock", () => {
    const p = mapMarketplaceProductToPresentation(base);
    expect(p.title).toBe("Public cream");
    expect(p.priceLabel).toBe("€9.99");
    expect(p.badges?.some((b) => b.id === "low-stock")).toBe(true);
    expect(p.badges?.some((b) => b.id === "visible")).toBe(true);
  });

  it("shows hidden badge when not publicly visible", () => {
    const p = mapMarketplaceProductToPresentation({
      ...base,
      isPubliclyVisible: false,
    });
    expect(p.badges?.some((b) => b.id === "hidden")).toBe(true);
  });
});
