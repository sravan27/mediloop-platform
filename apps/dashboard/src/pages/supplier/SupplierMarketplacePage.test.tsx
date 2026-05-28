/* @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import SupplierMarketplacePage from "./SupplierMarketplacePage";

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ userRole: "supplier_admin" }),
}));

vi.mock("@/services/supplierMarketplaceApi", () => ({
  fetchSupplierMarketplaceEntitlements: vi.fn().mockResolvedValue({
    enabled: false,
    reason: "plan_missing_feature",
    listingLimit: null,
    currentPublishedListings: 0,
    planName: null,
    planKey: null,
  }),
  listSupplierMarketplaceListings: vi.fn().mockResolvedValue({ items: [] }),
  publishSupplierMarketplaceListing: vi.fn(),
  unpublishSupplierMarketplaceListing: vi.fn(),
  supplierComplianceStatusLabel: (s: string) => s,
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SupplierMarketplacePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierMarketplacePage", () => {
  it("renders marketplace page and disabled entitlement card", async () => {
    renderPage();
    expect(screen.getByTestId("supplier-marketplace-page")).toBeTruthy();
    expect(await screen.findByTestId("supplier-marketplace-entitlement-disabled")).toBeTruthy();
  });
});
