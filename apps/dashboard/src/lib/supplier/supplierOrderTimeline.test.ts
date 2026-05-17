import { describe, expect, it } from "vitest";
import { buildSupplierPortalOrderTimeline } from "./supplierOrderTimeline";
import type { ApiSanitizedSupplierOrderDetail } from "@/services/supplierApi";

function order(
  partial: Partial<ApiSanitizedSupplierOrderDetail>,
): ApiSanitizedSupplierOrderDetail {
  return {
    supplierOrderId: "o1",
    status: "submitted",
    pharmacyDisplayName: "P",
    buyerAccountCode: null,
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
    lineItems: [],
    ...partial,
  };
}

describe("buildSupplierPortalOrderTimeline", () => {
  it("includes fulfilment and pharmacy receipt steps", () => {
    const steps = buildSupplierPortalOrderTimeline(
      order({
        status: "shipped",
        acknowledgedAt: "2026-05-11T11:00:00.000Z",
        shippedAt: "2026-05-11T12:00:00.000Z",
      }),
    );
    const labels = steps.map((s) => s.label);
    expect(labels).toContain("Submitted");
    expect(labels).toContain("Acknowledged");
    expect(labels).toContain("Shipped");
    expect(labels).toContain("Received by pharmacy");
    expect(labels).not.toContain("Cancelled");
  });

  it("shows cancelled step when cancelled", () => {
    const steps = buildSupplierPortalOrderTimeline(
      order({ status: "cancelled" }),
    );
    expect(steps.some((s) => s.label === "Cancelled")).toBe(true);
  });
});
