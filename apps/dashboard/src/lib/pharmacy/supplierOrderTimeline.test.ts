/* @vitest-environment node */
import { describe, expect, it } from "vitest";

import {
  buildSupplierOrderTimeline,
  mergeStockReceiptViews,
  summarizeLineItems,
} from "./supplierOrderTimeline";
import type {
  ApiSupplierOrder,
  ApiSupplierOrderItem,
} from "@/services/pharmacySupplierApi";

function order(overrides: Partial<ApiSupplierOrder> = {}): ApiSupplierOrder {
  return {
    id: "ord-1",
    pharmacyTenantId: "tenant-1",
    supplierId: null,
    status: "draft",
    expectedDeliveryDate: null,
    createdByUserId: "user-owner",
    notes: null,
    createdAt: "2026-05-10T10:00:00.000Z",
    updatedAt: "2026-05-10T10:00:00.000Z",
    submittedAt: null,
    receivedAt: null,
    cancelledAt: null,
    ...overrides,
  };
}

function line(
  overrides: Partial<ApiSupplierOrderItem> = {},
): ApiSupplierOrderItem {
  return {
    id: "line-1",
    supplierOrderId: "ord-1",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Paracetamol",
    quantityOrdered: 10,
    quantityReceived: 0,
    unitCost: null,
    expectedDeliveryDate: null,
    createdAt: "2026-05-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("buildSupplierOrderTimeline", () => {
  it("draft order: created done, later stages pending", () => {
    const steps = buildSupplierOrderTimeline(order(), [line()]);
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.state]));
    expect(byId.draft_created).toBe("current");
    expect(byId.submitted).toBe("pending");
    expect(byId.partially_received).toBe("pending");
    expect(byId.received).toBe("pending");
  });

  it("submitted order: draft and submitted done", () => {
    const steps = buildSupplierOrderTimeline(
      order({
        status: "submitted",
        submittedAt: "2026-05-11T10:00:00.000Z",
      }),
      [line()],
    );
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.state]));
    expect(byId.draft_created).toBe("done");
    expect(byId.submitted).toBe("current");
    expect(byId.partially_received).toBe("pending");
  });

  it("partially received: partial step current", () => {
    const steps = buildSupplierOrderTimeline(
      order({
        status: "partially_received",
        submittedAt: "2026-05-11T10:00:00.000Z",
        updatedAt: "2026-05-12T10:00:00.000Z",
      }),
      [line({ quantityReceived: 4 })],
    );
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.state]));
    expect(byId.partially_received).toBe("current");
    expect(byId.received).toBe("pending");
    expect(steps.find((s) => s.id === "partially_received")?.description).toMatch(
      /6 unit/,
    );
  });

  it("fully received: all stages done", () => {
    const steps = buildSupplierOrderTimeline(
      order({
        status: "received",
        submittedAt: "2026-05-11T10:00:00.000Z",
        receivedAt: "2026-05-13T10:00:00.000Z",
      }),
      [line({ quantityReceived: 10 })],
    );
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });
});

describe("summarizeLineItems", () => {
  it("computes remaining and partial state", () => {
    const rows = summarizeLineItems([line({ quantityReceived: 3 })]);
    expect(rows[0].quantityRemaining).toBe(7);
    expect(rows[0].receiveState).toBe("partial");
  });

  it("marks complete when fully received", () => {
    const rows = summarizeLineItems([line({ quantityReceived: 10 })]);
    expect(rows[0].receiveState).toBe("complete");
    expect(rows[0].quantityRemaining).toBe(0);
  });
});

describe("mergeStockReceiptViews", () => {
  it("dedupes session impacts already persisted", () => {
    const persisted = [
      {
        movementId: "mov-1",
        stockItemId: "stock-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        medicationName: "Paracetamol",
        quantityReceived: 5,
        actorUserId: "user-1",
        receivedAt: "2026-05-12T10:00:00.000Z",
      },
    ];
    const rows = mergeStockReceiptViews(persisted, [
      {
        orderItemId: "line-1",
        stockItemId: "stock-1",
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP13",
        quantityReceived: 5,
        quantityAvailableBefore: 1,
        quantityAvailableAfter: 6,
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toBe("mov-1");
  });
});
