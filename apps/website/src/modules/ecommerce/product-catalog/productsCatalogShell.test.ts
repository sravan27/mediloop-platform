import { describe, expect, it } from "vitest";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  filterPublicCatalogProducts,
  getCatalogComplianceState,
  normalizeCatalogProduct,
} from "./catalogCompliance";
import { mapWebsiteProductToPresentation } from "./catalogPresentationAdapter";
import { MOCK_PUBLIC_CATALOG_PRODUCTS } from "./mockPublicCatalogProducts";
import {
  filterAndSortCatalogProducts,
  paginateCatalogProducts,
  type CatalogBrowseProduct,
} from "./productCatalogBrowseLogic";
import { getPublicCatalogProductById } from "./catalogProductLookup";

function buildCatalogDataset(): CatalogBrowseProduct[] {
  return [...MOCK_PUBLIC_CATALOG_PRODUCTS, ...CATALOG_COMPLIANCE_FIXTURES].map(
    (product) => normalizeCatalogProduct(product as CatalogBrowseProduct) as CatalogBrowseProduct,
  );
}

describe("products catalog shell browse logic", () => {
  const allProducts = buildCatalogDataset();
  const publicProducts = filterPublicCatalogProducts(allProducts);

  it("lists the same public product count as the mock marketplace catalog", () => {
    expect(publicProducts.length).toBe(MOCK_PUBLIC_CATALOG_PRODUCTS.length);
  });

  it("excludes prescription-required and secured medicines from public listing", () => {
    const ids = publicProducts.map((product) => product.id);
    expect(ids).not.toContain("rx-ref-amoxicillin");
    expect(ids).not.toContain("rx-secured-morphine");
    expect(ids).not.toContain("internal-pharmacy-stock");
    expect(ids).not.toContain("b2b-supplier-paracetamol");
  });

  it("filters products by search term", () => {
    const results = filterAndSortCatalogProducts(allProducts, { searchTerm: "Face Moisturizer" }, "newest");
    expect(results).toHaveLength(1);
    expect(results[0]?.name).toBe("Face Moisturizer");
  });

  it("filters products by category", () => {
    const results = filterAndSortCatalogProducts(allProducts, { category: "wearables" }, "newest");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((product) => product.category === "wearables")).toBe(true);
  });

  it("sorts products by name", () => {
    const results = filterAndSortCatalogProducts(allProducts, {}, "name");
    const names = results.map((product) => product.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("paginates browse results", () => {
    const filtered = filterAndSortCatalogProducts(allProducts, {}, "newest");
    const pageOne = paginateCatalogProducts(filtered, 1, 10);
    const pageTwo = paginateCatalogProducts(filtered, 2, 10);

    expect(pageOne.pageItems).toHaveLength(10);
    expect(pageTwo.pageItems.length).toBeGreaterThan(0);
    expect(pageOne.pageItems[0]?.id).not.toBe(pageTwo.pageItems[0]?.id);
  });
});

describe("catalog presentation adapter", () => {
  it("maps purchasable products with euro price labels", () => {
    const product = normalizeCatalogProduct(MOCK_PUBLIC_CATALOG_PRODUCTS[0]!) as CatalogBrowseProduct;
    const presentation = mapWebsiteProductToPresentation(product);
    expect(presentation.title).toBe(product.name);
    expect(presentation.priceLabel).toBe(`€${product.price.toFixed(2)}`);
  });

  it("maps regulated reference products without purchasable price", () => {
    const product = normalizeCatalogProduct(CATALOG_COMPLIANCE_FIXTURES[0]!) as CatalogBrowseProduct;
    const presentation = mapWebsiteProductToPresentation(product);
    expect(presentation.priceLabel).toBe("Reference");
    expect(getCatalogComplianceState(product).canAddToCart).toBe(false);
  });
});

describe("product detail lookup", () => {
  it("resolves public product detail by id", () => {
    const product = getPublicCatalogProductById("1");
    expect(product).not.toBeNull();
    expect(product?.name).toBe("Face Moisturizer");
  });

  it("does not resolve prescription-only products for public detail", () => {
    expect(getPublicCatalogProductById("rx-ref-amoxicillin")).toBeUndefined();
    expect(getPublicCatalogProductById("rx-secured-morphine")).toBeUndefined();
  });
});
