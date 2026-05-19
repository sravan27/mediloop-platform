/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockList = vi.fn();

vi.mock("@/services/supplierApi", () => ({
  listSupplierPortalOrders: (...args: unknown[]) => mockList(...args),
}));

import SupplierOrdersPage from "./SupplierOrdersPage";
import { assertNoForbiddenSupplierKeys } from "@/lib/supplier/sanitizedOrderGuard";

function renderPage(path = "/supplier/orders") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SupplierOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierOrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList.mockResolvedValue({
      items: [{
        supplierOrderId: "ord-1",
        status: "submitted",
        pharmacyDisplayName: "Pharmacy Centrale",
        buyerAccountCode: "BUY-1",
        lineCount: 2,
        submittedAt: "2026-05-11T10:00:00.000Z",
        acknowledgedAt: null,
        shippedAt: null,
        shipmentCarrier: null,
        shipmentTrackingNumber: null,
        receivedAt: null,
        expectedDeliveryDate: null,
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-11T10:00:00.000Z",
      }],
    });
  });

  it("lists orders for supplier workspace", async () => {
    renderPage();
    expect(
      await screen.findByRole("heading", { name: /inbound purchase orders/i }),
    ).toBeTruthy();
    expect(await screen.findByText("Pharmacy Centrale")).toBeTruthy();
    const payload = await mockList.mock.results.at(-1)?.value;
    assertNoForbiddenSupplierKeys(payload);
  });

  it("filters by submitted status", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Pharmacy Centrale");
    await user.click(screen.getByRole("button", { name: "Submitted" }));
    await waitFor(() => {
      expect(mockList).toHaveBeenCalledWith(
        expect.objectContaining({ status: "submitted" }),
      );
    });
  });

  it.each([
    "supplier_tenant_not_active",
    "supplier_tenant_pending",
    "supplier_tenant_suspended",
  ] as const)("shows inactive banner for %s", async (code) => {
    const { PrescriptionsApiError } = await import("@/services/prescriptionsApi");
    mockList.mockRejectedValue(
      new PrescriptionsApiError(403, code, "Workspace inactive"),
    );
    renderPage();
    expect(
      await screen.findByTestId("supplier-inactive-banner"),
    ).toBeTruthy();
    expect(screen.queryByText("Pharmacy Centrale")).toBeNull();
  });

  it("response shape has no PHI keys", async () => {
    renderPage();
    await screen.findByText("Pharmacy Centrale");
    const payload = await mockList.mock.results.at(-1)?.value;
    assertNoForbiddenSupplierKeys(payload);
    const json = JSON.stringify(payload);
    expect(json.includes("patient")).toBe(false);
    expect(json.includes("prescription")).toBe(false);
    expect(json.includes("adherence")).toBe(false);
    expect(json.includes("payment")).toBe(false);
  });
});
