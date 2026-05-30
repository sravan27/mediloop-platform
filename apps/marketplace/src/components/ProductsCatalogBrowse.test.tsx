/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  filterPublicCatalogProducts,
  normalizeBrowseProduct,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { MarketplaceCartProvider } from "@/context/MarketplaceCartContext";
import { ProductsCatalogBrowse } from "./ProductsCatalogBrowse";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const PUBLIC_PRODUCT = normalizeBrowseProduct({
  id: "live-otc-1",
  name: "Public OTC listing",
  description: "Eligible listing",
  price: 12.5,
  image: "",
  category: "Wellness",
  type: "OTC",
  brand: "Partner",
  stock: 3,
  regulationType: "otc",
  visibility: "public_marketplace",
  marketplaceDisplayMode: "purchasable",
} satisfies CatalogProduct);

function renderBrowse(products: CatalogProduct[]) {
  return render(
    <MarketplaceCartProvider>
      <ProductsCatalogBrowse products={products.map((p) => normalizeBrowseProduct(p))} />
    </MarketplaceCartProvider>,
  );
}

describe("ProductsCatalogBrowse", () => {
  it("renders public-safe product cards in catalog browse", () => {
    renderBrowse([PUBLIC_PRODUCT]);
    expect(screen.getByTestId("marketplace-products-catalog")).toBeTruthy();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
    expect(screen.getByTestId("marketplace-product-card-live-otc-1")).toBeTruthy();
  });

  it("does not render Rx or secured compliance fixtures when mixed in", () => {
    const mixed = filterPublicCatalogProducts([
      PUBLIC_PRODUCT,
      ...CATALOG_COMPLIANCE_FIXTURES,
    ]);
    renderBrowse(mixed);
    expect(screen.queryByText("Amoxicillin 500mg (reference)")).toBeNull();
    expect(screen.queryByText("Morphine sulfate (secured reference)")).toBeNull();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
  });
});
