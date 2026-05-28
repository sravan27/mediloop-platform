/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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

describe("SupplierFinderCard", () => {
  it("renders sponsored badge and ordering placeholder", () => {
    render(
      <SupplierFinderCard
        supplier={supplier({
          visibility: {
            sponsoredLabel: "sponsored",
            labels: ["Sponsored"],
            campaignId: "c1",
          },
        })}
      />,
    );
    expect(screen.getByText("Sponsored")).toBeTruthy();
    expect(screen.getByRole("button", { name: /ordering — coming soon/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /contact supplier/i })).toBeTruthy();
  });

  it("does not crash when positioning metadata is missing", () => {
    render(<SupplierFinderCard supplier={supplier({ positioning: null })} />);
    expect(screen.getByText("Acme Wholesale")).toBeTruthy();
  });
});
