/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import PharmacyMarketplaceProductsPage from "./PharmacyMarketplaceProductsPage";

vi.mock("@/components/layout/PharmacistLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/auth/useWorkspaceContext", () => ({
  usePharmacyOperationalApi: () => ({
    enabled: true,
    bootstrapping: false,
    needsPharmacyWorkspace: false,
  }),
}));

vi.mock("@/hooks/auth/useAutoPharmacyOperationalWorkspace", () => ({
  usePharmacyWorkspaceQueryScope: () => ({ tenantId: "tenant-1" }),
}));

const listMock = vi.fn();

vi.mock("@/services/pharmacyMarketplaceProductsApi", () => ({
  listPharmacyMarketplaceProducts: (...args: unknown[]) => listMock(...args),
  upsertPharmacyMarketplaceListing: vi.fn(),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PharmacyMarketplaceProductsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacyMarketplaceProductsPage", () => {
  beforeEach(() => {
    listMock.mockReset();
    listMock.mockResolvedValue({
      total: 1,
      items: [
        {
          stockItemId: "11111111-1111-4111-8111-111111111111",
          listingId: null,
          medicationCode: "1",
          medicationCodeSystem: "CIP",
          medicationName: "Vitamin C",
          medicationCatalogId: null,
          catalogDisplayName: null,
          quantityAvailable: 10,
          reorderThreshold: 5,
          availabilityStatus: "in_stock",
          isLowStock: false,
          salePrice: null,
          regulatoryType: "parapharmacy",
          publicTitle: "Vitamin C",
          publicSubtitle: null,
          publicDescription: null,
          publicPrice: null,
          imageUrl: null,
          categoryLabel: null,
          isPubliclyVisible: false,
          hasListing: false,
        },
      ],
    });
  });

  it("loads eligible marketplace products on mount", async () => {
    renderPage();
    expect(screen.getByText("Marketplace products")).toBeTruthy();
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    expect(await screen.findByText("Vitamin C")).toBeTruthy();
    expect(screen.getByText(/eligible product/)).toBeTruthy();
  });

  it("explains Rx products are excluded", () => {
    renderPage();
    expect(
      screen.getByText(/Prescription, secured, and controlled products never/i),
    ).toBeTruthy();
  });
});
