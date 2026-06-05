/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  filterPublicCatalogProducts,
  normalizeBrowseProduct,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { MarketplaceCartProvider } from "@/context/MarketplaceCartContext";
import { MarketplaceSavedProductsProvider } from "@/context/MarketplaceSavedProductsContext";
import { MarketplaceCatalogProductCard } from "./MarketplaceCatalogProductCard";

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

function renderProductCard(product: CatalogProduct) {
  return render(
    <MarketplaceCartProvider>
      <MarketplaceSavedProductsProvider>
        <div data-testid="marketplace-products-catalog">
          <div data-testid={`marketplace-product-card-${product.id}`}>
            <MarketplaceCatalogProductCard
              product={normalizeBrowseProduct(product)}
              viewMode="grid"
              onNavigate={() => {}}
            />
          </div>
        </div>
      </MarketplaceSavedProductsProvider>
    </MarketplaceCartProvider>,
  );
}

describe("MarketplaceCatalogProductCard", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 401,
        json: async () => ({}),
      }),
    );
  });

  it("renders public-safe product cards in catalog browse", () => {
    renderProductCard(PUBLIC_PRODUCT);
    expect(screen.getByTestId("marketplace-products-catalog")).toBeTruthy();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
    expect(screen.getByTestId("marketplace-product-card-live-otc-1")).toBeTruthy();
  });

  it("does not render sponsored badge without an explicit promotional label", () => {
    renderProductCard(PUBLIC_PRODUCT);
    expect(screen.queryByTestId("marketplace-sponsored-badge")).toBeNull();
  });

  it("renders sponsored badge when promotional label is provided", () => {
    renderProductCard(PUBLIC_PRODUCT);
    // Re-render with sponsored label via direct render
    render(
      <MarketplaceCartProvider>
        <MarketplaceSavedProductsProvider>
          <MarketplaceCatalogProductCard
            product={PUBLIC_PRODUCT}
            viewMode="grid"
            sponsoredLabel="Sponsored"
            onNavigate={() => {}}
          />
        </MarketplaceSavedProductsProvider>
      </MarketplaceCartProvider>,
    );
    expect(screen.getByTestId("marketplace-sponsored-badge")).toBeTruthy();
    expect(screen.getByText("Sponsored")).toBeTruthy();
  });

  it("does not render Rx or secured compliance fixtures when mixed in", () => {
    const mixed = filterPublicCatalogProducts([
      PUBLIC_PRODUCT,
      ...CATALOG_COMPLIANCE_FIXTURES,
    ]);
    for (const product of mixed) {
      renderProductCard(product);
    }
    expect(screen.queryByText("Amoxicillin 500mg (reference)")).toBeNull();
    expect(screen.queryByText("Morphine sulfate (secured reference)")).toBeNull();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
  });
});
