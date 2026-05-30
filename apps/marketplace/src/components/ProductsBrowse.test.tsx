/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  CATALOG_COMPLIANCE_FIXTURES,
  filterPublicCatalogProducts,
  type CatalogProduct,
} from "@mediloop/public-marketplace-catalog";
import { ProductsBrowse } from "./ProductsBrowse";

const PUBLIC_PRODUCT: CatalogProduct = {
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
};

describe("ProductsBrowse", () => {
  it("renders public-safe product cards", () => {
    render(<ProductsBrowse products={[PUBLIC_PRODUCT]} />);
    expect(screen.getByTestId("marketplace-products-grid")).toBeTruthy();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
    expect(screen.getByTestId("marketplace-product-card-live-otc-1")).toBeTruthy();
  });

  it("does not render Rx or secured compliance fixtures when mixed in", () => {
    const mixed = filterPublicCatalogProducts([
      PUBLIC_PRODUCT,
      ...CATALOG_COMPLIANCE_FIXTURES,
    ]);
    render(<ProductsBrowse products={mixed} />);
    expect(screen.queryByText("Amoxicillin 500mg (reference)")).toBeNull();
    expect(screen.queryByText("Morphine sulfate (secured reference)")).toBeNull();
    expect(screen.getByText("Public OTC listing")).toBeTruthy();
  });
});
