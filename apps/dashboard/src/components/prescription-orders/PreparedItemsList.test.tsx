/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PreparedItemsList } from "./PreparedItemsList";
import type { OrderPaymentInfo } from "@/services/prescriptionOrdersApi";

const paymentInfo: OrderPaymentInfo = {
  order: {
    id: "order-1",
    prescriptionId: "rx-1",
    pharmacyTenantId: "ph-1",
    status: "awaiting_payment",
    totalAmount: 25,
    reimbursedAmount: 5,
    patientDueAmount: 20,
    currencyCode: "EUR",
    lockedForPaymentAt: "2026-01-01T00:00:00Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-01-01T00:00:00Z",
  },
  items: [
    {
      id: "item-1",
      prescriptionItemId: "pi-1",
      dispensedMedicationName: "Ibuprofen 400mg",
      isGenericSubstitution: true,
      quantity: 2,
      unitPrice: 10,
      status: "confirmed",
      unavailableReason: null,
      patientChoice: null,
    },
  ],
  paymentSession: null,
};

describe("PreparedItemsList", () => {
  it("renders prepared items and amount due", () => {
    render(<PreparedItemsList paymentInfo={paymentInfo} />);

    expect(screen.getByTestId("prescription-order-prepared-items")).toBeTruthy();
    expect(screen.getByText(/Ibuprofen 400mg/)).toBeTruthy();
    expect(screen.getByText(/\(generic\)/)).toBeTruthy();
    expect(screen.getByText("Amount due")).toBeTruthy();
    expect(screen.getAllByText("€20.00").length).toBeGreaterThanOrEqual(1);
  });

  it("returns null when there are no items", () => {
    const { container } = render(
      <PreparedItemsList paymentInfo={{ ...paymentInfo, items: [] }} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
