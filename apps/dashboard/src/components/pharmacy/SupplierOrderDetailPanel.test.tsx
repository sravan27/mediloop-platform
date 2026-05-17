/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { SupplierOrderDetailPanel } from "./SupplierOrderDetailPanel";
import type { SupplierOrderDetailResponse } from "@/services/pharmacySupplierApi";

function detail(
  overrides: Partial<SupplierOrderDetailResponse> = {},
): SupplierOrderDetailResponse {
  return {
    order: {
      id: "ord-1",
      pharmacyTenantId: "tenant-1",
      supplierId: null,
      status: "partially_received",
      expectedDeliveryDate: null,
      createdByUserId: "owner-user-id-12345678",
      notes: null,
      createdAt: "2026-05-10T10:00:00.000Z",
      updatedAt: "2026-05-12T10:00:00.000Z",
      submittedAt: "2026-05-11T10:00:00.000Z",
      receivedAt: null,
      cancelledAt: null,
    },
    items: [
      {
        id: "line-1",
        supplierOrderId: "ord-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Paracetamol 500mg",
        quantityOrdered: 10,
        quantityReceived: 4,
        unitCost: null,
        expectedDeliveryDate: null,
        createdAt: "2026-05-10T10:00:00.000Z",
      },
    ],
    actors: {
      createdByUserId: "owner-user-id-12345678",
      submittedByUserId: "owner-user-id-12345678",
      receivedByUserId: null,
    },
    stockReceipts: [
      {
        movementId: "mov-1",
        stockItemId: "stock-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Paracetamol 500mg",
        quantityReceived: 4,
        actorUserId: "pharmacist-user",
        receivedAt: "2026-05-12T10:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("SupplierOrderDetailPanel", () => {
  it("renders timeline and partial line receive status", () => {
    render(<SupplierOrderDetailPanel detail={detail()} />);
    expect(screen.getByTestId("supplier-order-detail")).toBeTruthy();
    expect(screen.getByText(/order timeline/i)).toBeTruthy();
    expect(screen.getAllByText(/partially received/i).length).toBeGreaterThan(0);
    expect(
      document.querySelector('[data-line-receive-state="partial"]'),
    ).toBeTruthy();
  });

  it("renders fully received order timeline and line state", () => {
    render(
      <SupplierOrderDetailPanel
        detail={detail({
          order: {
            ...detail().order,
            status: "received",
            receivedAt: "2026-05-13T10:00:00.000Z",
          },
          items: [
            {
              ...detail().items[0],
              quantityReceived: 10,
            },
          ],
          actors: {
            createdByUserId: "owner-user-id-12345678",
            submittedByUserId: "owner-user-id-12345678",
            receivedByUserId: "pharmacist-user-id",
          },
        })}
      />,
    );
    expect(screen.getAllByText(/fully received/i).length).toBeGreaterThan(0);
    expect(
      document.querySelector('[data-line-receive-state="complete"]'),
    ).toBeTruthy();
  });

  it("shows stock impact history from receipts", () => {
    render(<SupplierOrderDetailPanel detail={detail()} />);
    expect(screen.getByText(/stock impact history/i)).toBeTruthy();
    expect(screen.getByText(/\+4 units booked to stock/i)).toBeTruthy();
  });
});
