import { describe, expect, it } from "vitest";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  filterPublicCatalogProducts,
} from "./catalogCompliance";
import type { CatalogProduct } from "./types";

const PUBLIC_OTC: CatalogProduct = {
  id: "otc-vitamin-c",
  name: "Vitamin C 1000mg",
  description: "Eligible OTC listing",
  price: 9.99,
  image: "",
  category: "Wellness",
  type: "OTC",
  brand: "WellCo",
  stock: 10,
  regulationType: "otc",
  visibility: "public_marketplace",
  marketplaceDisplayMode: "purchasable",
};

describe("filterPublicCatalogProducts", () => {
  it("keeps eligible public marketplace listings", () => {
    const filtered = filterPublicCatalogProducts([PUBLIC_OTC]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.id).toBe("otc-vitamin-c");
  });

  it("excludes Rx, secured, private, and B2B compliance fixtures", () => {
    const mixed = [PUBLIC_OTC, ...CATALOG_COMPLIANCE_FIXTURES];
    const filtered = filterPublicCatalogProducts(mixed);
    expect(filtered.map((p) => p.id)).toEqual(["otc-vitamin-c"]);
  });
});
