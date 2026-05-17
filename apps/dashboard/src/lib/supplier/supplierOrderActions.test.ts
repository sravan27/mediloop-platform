import { describe, expect, it } from "vitest";
import {
  canAcknowledgeSupplierOrder,
  canCancelSupplierOrder,
  canShipSupplierOrder,
} from "./supplierOrderActions";
import type { ApiSanitizedSupplierOrderDetail } from "@/services/supplierApi";

const base: ApiSanitizedSupplierOrderDetail = {
  supplierOrderId: "o1",
  status: "submitted",
  pharmacyDisplayName: "Pharmacy",
  buyerAccountCode: null,
  lineCount: 1,
  submittedAt: null,
  acknowledgedAt: null,
  shippedAt: null,
  shipmentCarrier: null,
  shipmentTrackingNumber: null,
  receivedAt: null,
  expectedDeliveryDate: null,
  createdAt: "",
  updatedAt: "",
  lineItems: [{
    orderItemId: "l1",
    medicationName: "Med",
    medicationCode: "x",
    medicationCodeSystem: "CIP13",
    quantityOrdered: 10,
    quantityReceived: 0,
    quantityRemaining: 10,
  }],
};

describe("supplierOrderActions", () => {
  it("acknowledge only when submitted", () => {
    expect(canAcknowledgeSupplierOrder({ status: "submitted" })).toBe(true);
    expect(canAcknowledgeSupplierOrder({ status: "acknowledged" })).toBe(false);
  });

  it("ship only when acknowledged", () => {
    expect(canShipSupplierOrder({ status: "acknowledged" })).toBe(true);
    expect(canShipSupplierOrder({ status: "submitted" })).toBe(false);
  });

  it("cancel when submitted/acknowledged without receipts", () => {
    expect(canCancelSupplierOrder(base)).toBe(true);
    expect(
      canCancelSupplierOrder({
        ...base,
        status: "acknowledged",
        lineItems: [{ ...base.lineItems[0], quantityReceived: 2 }],
      }),
    ).toBe(false);
    expect(canCancelSupplierOrder({ ...base, status: "shipped" })).toBe(false);
  });
});
