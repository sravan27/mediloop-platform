/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SupplierFinderCard } from "./SupplierFinderCard";
import type { SupplierDiscoverItem } from "@/services/supplierDiscoverApi";

function supplier(overrides: Partial<SupplierDiscoverItem> = {}): SupplierDiscoverItem {
  return {
    supplierId: "s1",
    companyName: "Acme Wholesale",
    legalName: "Acme SARL",
    tradingName: null,
    logoUrl: null,
    categories: ["otc"],
    country: "LU",
    region: "Luxembourg",
    deliveryCapabilities: ["b2b_catalog"],
    fulfilmentIndicators: [],
    marketplaceParticipation: true,
    otcCatalogAvailable: true,
    featured: false,
    visibility: {
      sponsoredLabel: null,
      labels: [],
      campaignId: null,
    },
    positioning: null,
    contactEmail: "buy@acme.test",
    orderingAvailable: false,
    ...overrides,
  };
}

function renderCard(item: SupplierDiscoverItem) {
  return render(
    <MemoryRouter>
      <SupplierFinderCard supplier={item} />
    </MemoryRouter>,
  );
}

describe("SupplierFinderCard", () => {
  it("renders sponsored badge and browse catalogue link", () => {
    renderCard(
      supplier({
        visibility: {
          sponsoredLabel: "sponsored",
          labels: ["Sponsored"],
          campaignId: "c1",
        },
      }),
    );
    expect(screen.getByText("Sponsored")).toBeTruthy();
    expect(screen.getByRole("link", { name: /browse catalogue/i })).toHaveAttribute(
      "href",
      "/pharmacy/supplier-catalog/s1",
    );
    expect(screen.getByRole("link", { name: /contact/i })).toBeTruthy();
  });

  it("shows browse catalogue even when supplier has no active SKUs yet", () => {
    renderCard(supplier({ marketplaceParticipation: false }));
    expect(screen.getByRole("link", { name: /browse catalogue/i })).toBeTruthy();
    expect(screen.getByText(/no active skus yet/i)).toBeTruthy();
  });
});
