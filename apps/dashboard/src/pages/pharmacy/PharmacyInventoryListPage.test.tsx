/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/layout/PharmacistLayout", () => ({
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
  useAutoPharmacyOperationalWorkspace: () => {},
  usePharmacyWorkspaceQueryScope: () => ({
    membershipId: "ph-membership",
    tenantId: "pharmacy-tenant",
  }),
}));

vi.mock("@/services/pharmacyInventoryApi", () => ({
  listPharmacyStock: vi.fn(),
  getPharmacyStockSummary: vi.fn().mockResolvedValue({
    lowStockCount: 0,
    pendingReorderProposalCount: 0,
  }),
  linkPharmacyStockToMedicationCatalog: vi.fn(),
}));

import PharmacyInventoryListPage from "./PharmacyInventoryListPage";
import { listPharmacyStock } from "@/services/pharmacyInventoryApi";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PharmacyInventoryListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacyInventoryListPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows link action when stock is not linked to databank", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({
      items: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          medicationCode: "3400930000000",
          medicationCodeSystem: "CIP13",
          medicationName: "Manual entry",
          medicationCatalogId: null,
          catalogDisplayName: null,
          batchNumber: null,
          quantityAvailable: 5,
          quantityReserved: 0,
          reorderThreshold: 2,
          availabilityStatus: "in_stock",
          isLowStock: false,
          hasPendingSupplierOrder: false,
          expectedRestockDate: null,
          lastMovementAt: null,
        },
      ],
    });
    renderPage();
    expect(
      await screen.findByRole("button", {
        name: /link to medication databank/i,
      }),
    ).toBeTruthy();
  });

  it("shows catalog display name when stock is linked", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({
      items: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          medicationCode: "3400930000000",
          medicationCodeSystem: "CIP13",
          medicationName: "Doliprane",
          medicationCatalogId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          catalogDisplayName: "Doliprane 500 mg (BDPM)",
          batchNumber: "LOT-1",
          quantityAvailable: 10,
          quantityReserved: 0,
          reorderThreshold: 5,
          availabilityStatus: "in_stock",
          isLowStock: false,
          hasPendingSupplierOrder: false,
          expectedRestockDate: null,
          lastMovementAt: null,
        },
      ],
    });
    renderPage();
    expect(
      await screen.findByText("Doliprane 500 mg (BDPM)"),
    ).toBeTruthy();
  });

  it("shows read-only inventory copy without marketplace purchase CTAs", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({ items: [] });
    renderPage();
    expect(
      await screen.findByRole("heading", { name: /pharmacy inventory/i }),
    ).toBeTruthy();
    expect(screen.getByText(/select a row/i)).toBeTruthy();
    expect(screen.queryByText(/add to cart/i)).toBeNull();
    expect(screen.queryByText(/buy now/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /checkout/i })).toBeNull();
    expect(screen.queryByText(/start preparation/i)).toBeNull();
  });
});
