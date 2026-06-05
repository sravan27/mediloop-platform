/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { normalizeBrowseProduct } from "@mediloop/public-marketplace-catalog";
import { MarketplaceCartProvider } from "@/context/MarketplaceCartContext";
import { MarketplaceCartDrawerProvider } from "@/context/MarketplaceCartDrawerContext";
import { MarketplaceSavedProductsProvider } from "@/context/MarketplaceSavedProductsContext";
import { ProductDetailView } from "./ProductDetailView";

const product = normalizeBrowseProduct({
  id: "live-otc-1",
  name: "Vitamin C 1000mg",
  description: "Daily wellness supplement",
  price: 9.99,
  image: "",
  category: "Wellness",
  type: "OTC",
  brand: "WellCo",
  stock: 10,
  regulationType: "otc",
  visibility: "public_marketplace",
  marketplaceDisplayMode: "purchasable",
});

describe("ProductDetailView", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 401,
        json: async () => ({}),
      }),
    );
  });

  it("renders real product detail content", () => {
    render(
      <MarketplaceCartProvider>
        <MarketplaceCartDrawerProvider>
          <MarketplaceSavedProductsProvider>
            <ProductDetailView product={product} siblingProducts={[product]} />
          </MarketplaceSavedProductsProvider>
        </MarketplaceCartDrawerProvider>
      </MarketplaceCartProvider>,
    );
    expect(screen.getByTestId("marketplace-product-detail")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Vitamin C 1000mg" })).toBeTruthy();
    expect(screen.getByText("Daily wellness supplement")).toBeTruthy();
    expect(screen.getByText("Add to cart")).toBeTruthy();
  });
});
