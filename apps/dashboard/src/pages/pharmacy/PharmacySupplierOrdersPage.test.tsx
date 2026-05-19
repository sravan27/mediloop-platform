/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/routing/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockList = vi.fn();
const mockGet = vi.fn();

vi.mock("@/services/pharmacySupplierApi", () => ({
  listSupplierOrders: (...args: unknown[]) => mockList(...args),
  getSupplierOrder: (...args: unknown[]) => mockGet(...args),
  createSupplierOrder: vi.fn(),
  submitSupplierOrder: vi.fn(),
  receiveSupplierOrder: vi.fn(),
}));

const mockUseAuth = vi.fn();

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => mockUseAuth(),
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

import PharmacySupplierOrdersPage from "./PharmacySupplierOrdersPage";

function renderPage(initial = "/pharmacy/supplier-orders") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initial]}>
        <PharmacySupplierOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PharmacySupplierOrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ userRole: "pharmacy_owner" });
    mockList.mockResolvedValue({ items: [] });
    mockGet.mockResolvedValue({
      order: {
        id: "ord-draft",
        pharmacyTenantId: "t1",
        supplierId: null,
        status: "draft",
        expectedDeliveryDate: null,
        createdByUserId: "owner-1",
        notes: null,
        createdAt: "2026-05-10T10:00:00.000Z",
        updatedAt: "2026-05-10T10:00:00.000Z",
        submittedAt: null,
        receivedAt: null,
        cancelledAt: null,
      },
      items: [],
      actors: {
        createdByUserId: "owner-1",
        submittedByUserId: null,
        receivedByUserId: null,
      },
      stockReceipts: [],
    });
  });

  it("filters list by draft status via chips", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: /supplier orders/i });

    await user.click(screen.getByRole("button", { name: "Draft" }));

    await waitFor(() => {
      expect(mockList).toHaveBeenCalledWith(
        expect.objectContaining({ status: "draft" }),
      );
    });
    expect(
      await screen.findByText(/no draft supplier orders/i),
    ).toBeTruthy();
  });

  it("pharmacist: read-only banner, no submit, no new draft", async () => {
    mockUseAuth.mockReturnValue({ userRole: "pharmacist" });
    renderPage("/pharmacy/supplier-orders?orderId=ord-draft");
    expect(
      await screen.findByTestId("supplier-orders-read-only-banner"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /new draft order/i })).toBeNull();
    await waitFor(() => {
      expect(screen.getByTestId("supplier-order-detail")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /submit to supplier/i })).toBeNull();
  });

  it("owner: submit visible on draft, receive hidden until submitted", async () => {
    mockUseAuth.mockReturnValue({ userRole: "pharmacy_owner" });
    renderPage("/pharmacy/supplier-orders?orderId=ord-draft");
    expect(
      await screen.findByRole("button", { name: /submit to supplier/i }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /mark received/i })).toBeNull();
    expect(screen.queryByTestId("supplier-orders-read-only-banner")).toBeNull();
  });
});
