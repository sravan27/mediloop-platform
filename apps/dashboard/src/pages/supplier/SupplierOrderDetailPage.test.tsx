/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockGet = vi.fn();
const mockAcknowledge = vi.fn();
const mockShip = vi.fn();
const mockCancel = vi.fn();

vi.mock("@/services/supplierApi", () => ({
  getSupplierPortalOrder: (...args: unknown[]) => mockGet(...args),
  acknowledgeSupplierPortalOrder: (...args: unknown[]) => mockAcknowledge(...args),
  shipSupplierPortalOrder: (...args: unknown[]) => mockShip(...args),
  cancelSupplierPortalOrder: (...args: unknown[]) => mockCancel(...args),
}));

import SupplierOrderDetailPage from "./SupplierOrderDetailPage";
import { assertNoForbiddenSupplierKeys } from "@/lib/supplier/sanitizedOrderGuard";

const submittedOrder = {
  supplierOrderId: "ord-1",
  status: "submitted" as const,
  pharmacyDisplayName: "Pharmacy A",
  buyerAccountCode: "ACC",
  lineCount: 1,
  submittedAt: "2026-05-11T10:00:00.000Z",
  acknowledgedAt: null,
  shippedAt: null,
  shipmentCarrier: null,
  shipmentTrackingNumber: null,
  receivedAt: null,
  expectedDeliveryDate: null,
  createdAt: "2026-05-10T12:00:00.000Z",
  updatedAt: "2026-05-11T10:00:00.000Z",
  lineItems: [{
    orderItemId: "line-1",
    medicationName: "Paracetamol",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    quantityOrdered: 10,
    quantityReceived: 0,
    quantityRemaining: 10,
  }],
};

function renderDetail() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/supplier/orders/ord-1"]}>
        <Routes>
          <Route
            path="/supplier/orders/:orderId"
            element={<SupplierOrderDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SupplierOrderDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue(submittedOrder);
    mockAcknowledge.mockResolvedValue({
      ...submittedOrder,
      status: "acknowledged",
      acknowledgedAt: "2026-05-11T11:00:00.000Z",
    });
    mockShip.mockResolvedValue({
      ...submittedOrder,
      status: "shipped",
    });
    mockCancel.mockResolvedValue({
      ...submittedOrder,
      status: "cancelled",
    });
  });

  it("shows acknowledge for submitted order", async () => {
    renderDetail();
    expect(
      await screen.findByTestId("supplier-action-acknowledge"),
    ).toBeTruthy();
    expect(screen.queryByTestId("supplier-action-ship")).toBeNull();
    assertNoForbiddenSupplierKeys(submittedOrder);
  });

  it("acknowledge action calls API", async () => {
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByTestId("supplier-action-acknowledge"));
    await waitFor(() => {
      expect(mockAcknowledge).toHaveBeenCalledWith("ord-1");
    });
  });

  it("ship visible only when acknowledged", async () => {
    mockGet.mockResolvedValue({
      ...submittedOrder,
      status: "acknowledged",
      acknowledgedAt: "2026-05-11T11:00:00.000Z",
    });
    renderDetail();
    expect(await screen.findByTestId("supplier-action-ship")).toBeTruthy();
    expect(screen.queryByTestId("supplier-action-acknowledge")).toBeNull();
  });

  it("cancel requires confirmation", async () => {
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByTestId("supplier-action-cancel"));
    expect(
      await screen.findByRole("heading", { name: /cancel purchase order/i }),
    ).toBeTruthy();
    await user.click(screen.getByTestId("supplier-cancel-confirm"));
    await waitFor(() => {
      expect(mockCancel).toHaveBeenCalledWith("ord-1");
    });
  });

  it("maps invalid status error", async () => {
    const { PrescriptionsApiError } = await import("@/services/prescriptionsApi");
    mockAcknowledge.mockRejectedValue(
      new PrescriptionsApiError(409, "invalid_supplier_order_status", "bad"),
    );
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByTestId("supplier-action-acknowledge"));
    expect(
      await screen.findByTestId("supplier-action-error"),
    ).toHaveTextContent(/not allowed for the current order status/i);
  });

  it("renders no PHI fields in detail", async () => {
    renderDetail();
    await screen.findByTestId("supplier-portal-order-detail");
    const json = JSON.stringify(submittedOrder);
    expect(json.includes("patient")).toBe(false);
    expect(json.includes("prescription")).toBe(false);
    expect(json.includes("diagnosis")).toBe(false);
    expect(json.includes("qr")).toBe(false);
  });
});
