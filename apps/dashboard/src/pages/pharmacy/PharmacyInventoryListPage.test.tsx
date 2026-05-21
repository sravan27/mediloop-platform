/* @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    totalStockItems: 0,
    lowStockCount: 0,
    expiringSoonCount: 0,
    linkedToDatabankCount: 0,
    pendingReorderProposalCount: 0,
  }),
  linkPharmacyStockToMedicationCatalog: vi.fn(),
}));

import PharmacyInventoryListPage from "./PharmacyInventoryListPage";
import { listPharmacyStock } from "@/services/pharmacyInventoryApi";

const linkedRow = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  medicationCode: "3400930000000",
  medicationCodeSystem: "CIP13",
  medicationName: "Doliprane",
  medicationCatalogId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  catalogDisplayName: "Doliprane 500 mg (BDPM)",
  batchNumber: "LOT-1",
  quantityAvailable: 2,
  quantityReserved: 0,
  reorderThreshold: 5,
  availabilityStatus: "low_stock" as const,
  isLowStock: true,
  hasPendingSupplierOrder: false,
  expectedRestockDate: null,
  lastMovementAt: null,
  expiryDate: "2026-06-01",
  prescriptionRequired: true,
  securedPrescriptionRequired: true,
  controlledSubstanceFlag: true,
};

const unlinkedRow = {
  ...linkedRow,
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  medicationName: "Manual entry",
  medicationCatalogId: null,
  catalogDisplayName: null,
  isLowStock: false,
  availabilityStatus: "in_stock" as const,
  prescriptionRequired: false,
  securedPrescriptionRequired: false,
  controlledSubstanceFlag: false,
};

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

function getLinkDatabankButton() {
  const buttons = screen.getAllByRole("button", { name: /link databank/i });
  const actionButton = buttons.find((element) => element.tagName === "BUTTON");
  if (!actionButton) {
    throw new Error("Expected a Link databank action button");
  }
  return actionButton;
}

describe("PharmacyInventoryListPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listPharmacyStock).mockResolvedValue({
      items: [linkedRow],
      total: 1,
    });
  });

  it("renders shared catalog shell controls", () => {
    renderPage();
    expect(screen.getByPlaceholderText(/search name, code, batch/i)).toBeTruthy();
    expect(screen.getByLabelText("Grid view")).toBeTruthy();
    expect(screen.getByLabelText("List view")).toBeTruthy();
    expect(screen.getByLabelText("Sort by")).toBeTruthy();
  });

  it("loads the first page without a search term", async () => {
    renderPage();
    await waitFor(() => {
      expect(listPharmacyStock).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: "low_stock",
          sortDir: "asc",
          limit: 20,
          offset: 0,
        }),
      );
    });
    expect(await screen.findByText("Doliprane")).toBeTruthy();
  });

  it("shows link action when stock is not linked to databank", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({
      items: [unlinkedRow],
      total: 1,
    });
    renderPage();
    await waitFor(() => expect(getLinkDatabankButton()).toBeTruthy());
  });

  it("shows catalog display name when stock is linked", async () => {
    renderPage();
    expect(await screen.findByText("Doliprane 500 mg (BDPM)")).toBeTruthy();
  });

  it("shows controlled and low stock indicators", async () => {
    renderPage();
    expect(await screen.findByText("Doliprane")).toBeTruthy();
    expect(screen.getAllByText("Low stock").length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText("Controlled")).toBeTruthy();
    expect(await screen.findByText("Secured prescription")).toBeTruthy();
  });

  it("filters results when search input changes", async () => {
    renderPage();
    await waitFor(() => expect(listPharmacyStock).toHaveBeenCalled());
    vi.mocked(listPharmacyStock).mockClear();
    fireEvent.change(screen.getByPlaceholderText(/search name, code, batch/i), {
      target: { value: "dolip" },
    });
    await waitFor(() => {
      expect(listPharmacyStock).toHaveBeenCalledWith(
        expect.objectContaining({ search: "dolip" }),
      );
    });
  });

  it("paginates without a search term", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({
      items: [linkedRow],
      total: 25,
    });
    renderPage();
    await waitFor(() => expect(listPharmacyStock).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "2" }));
    await waitFor(() => {
      expect(listPharmacyStock).toHaveBeenCalledWith(
        expect.objectContaining({ offset: 20, limit: 20 }),
      );
    });
  });

  it("shows empty workspace stats and databank CTA when inventory is empty", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({ items: [], total: 0 });
    renderPage();
    expect(await screen.findByText("No stock items yet")).toBeTruthy();
    expect(
      screen.getByText(
        /add medications from the medication databank to start building your pharmacy stock/i,
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /open medication databank/i }),
    ).toHaveAttribute("href", "/pharmacy/medication-catalog");
    expect(screen.getByText("Total stock items")).toBeTruthy();
    expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByText("Doliprane")).toBeNull();
  });

  it("shows filter empty state without databank CTA when filters match nothing", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({ items: [], total: 0 });
    renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search name, code, batch/i), {
      target: { value: "missing-product" },
    });
    expect(await screen.findByText("No matches")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /open medication databank/i })).toBeNull();
  });

  it("shows read-only inventory copy without marketplace purchase CTAs", async () => {
    vi.mocked(listPharmacyStock).mockResolvedValue({ items: [], total: 0 });
    renderPage();
    expect(
      await screen.findByRole("heading", { name: /pharmacy inventory/i }),
    ).toBeTruthy();
    expect(screen.getByText(/your pharmacy's private stock on hand/i)).toBeTruthy();
    expect(screen.getByText(/not the national medication databank/i)).toBeTruthy();
    expect(screen.queryByText(/add to cart/i)).toBeNull();
    expect(screen.queryByText(/buy now/i)).toBeNull();
  });
});
