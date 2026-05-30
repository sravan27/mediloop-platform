import { describe, expect, it } from "vitest";
import { findCatalogProductById, normalizeBrowseProduct } from "./browseLogic";
import type { CatalogProduct } from "./types";

const product: CatalogProduct = {
  id: "listing-abc",
  name: "Test product",
  description: "desc",
  price: 1,
  image: "",
  category: "Wellness",
  type: "OTC",
  brand: "Brand",
  stock: 1,
  regulationType: "otc",
  visibility: "public_marketplace",
};

describe("findCatalogProductById", () => {
  it("finds product by id", () => {
    const found = findCatalogProductById([product], "listing-abc");
    expect(found?.name).toBe("Test product");
    expect(found?.subcategory).toBe("Wellness");
  });

  it("returns undefined for unknown id", () => {
    expect(findCatalogProductById([product], "missing")).toBeUndefined();
  });
});

describe("normalizeBrowseProduct", () => {
  it("fills subcategory from category when missing", () => {
    expect(normalizeBrowseProduct(product).subcategory).toBe("Wellness");
  });
});
