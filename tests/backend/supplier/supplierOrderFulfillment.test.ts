/**
 * Supplier order fulfilment — Track A P2 service tests.
 */

// deno-lint-ignore-file no-explicit-any

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierOrderFulfillmentService } from "../../../backend/modules/supplier/services/supplierOrderFulfillmentService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import type { SupplierOrder } from "../../../backend/modules/prescriptions/types/pharmacy.ts";
import type { SanitizedSupplierOrderDetail } from "../../../backend/modules/supplier/types/supplierOrderViews.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SUPPLIER_A = "22222222-2222-4222-8222-222222222222";
const SUPPLIER_B = "33333333-3333-4333-8333-333333333333";
const PHARMACY = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const supplierAdmin: SupplierActor = {
  userId: "user-1",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER_A,
  membershipId: "mem-1",
};

const supplierStaff: SupplierActor = {
  ...supplierAdmin,
  role: "supplier_staff",
};
function baseOrder(status: SupplierOrder["status"]): SupplierOrder & {
  pharmacyDisplayName: string;
} {
  return {
    id: ORDER_ID,
    pharmacyTenantId: PHARMACY,
    supplierId: SUPPLIER_A,
    status,
    expectedDeliveryDate: null,
    createdByUserId: "hidden",
    notes: null,
    createdAt: "2026-05-10T12:00:00.000Z",
    updatedAt: "2026-05-11T10:00:00.000Z",
    submittedAt: "2026-05-11T10:00:00.000Z",
    acknowledgedAt: null,
    shippedAt: null,
    shipmentCarrier: null,
    shipmentTrackingNumber: null,
    receivedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    pharmacyDisplayName: "Pharmacy A",
  };
}

const sanitizedDetail: SanitizedSupplierOrderDetail = {
  supplierOrderId: ORDER_ID,
  status: "acknowledged",
  pharmacyDisplayName: "Pharmacy A",
  buyerAccountCode: "BUY-1",
  submittedAt: "2026-05-11T10:00:00.000Z",
  acknowledgedAt: "2026-05-11T11:00:00.000Z",
  shippedAt: null,
  shipmentCarrier: null,
  shipmentTrackingNumber: null,
  receivedAt: null,
  expectedDeliveryDate: null,
  createdAt: "2026-05-10T12:00:00.000Z",
  updatedAt: "2026-05-11T11:00:00.000Z",
  lineItems: [],
};

function buildService(overrides: {
  order?: SupplierOrder & { pharmacyDisplayName: string };
  markAcknowledged?: () => Promise<SupplierOrder | null>;
  markShipped?: () => Promise<SupplierOrder | null>;
  markCancelled?: () => Promise<SupplierOrder | null>;
  items?: Array<{ quantityReceived: number }>;
  tenantStatus?: "active" | "suspended";
}) {
  const order = overrides.order ?? baseOrder("submitted");
  const outboxEvents: string[] = [];
  const auditPurposes: string[] = [];

  const service = new SupplierOrderFulfillmentService(
    {
      findByIdForSupplier: (_supplier: string, id: string) =>
        Promise.resolve(id === ORDER_ID ? order : null),
      listItemsForOrder: () =>
        Promise.resolve(
          (overrides.items ?? [{ quantityReceived: 0 }]).map((line, i) => ({
            id: `line-${i}`,
            supplierOrderId: ORDER_ID,
            medicationCode: "x",
            medicationCodeSystem: "CIP13",
            medicationName: "Med",
            quantityOrdered: 10,
            quantityReceived: line.quantityReceived,
            unitCost: null,
            expectedDeliveryDate: null,
            createdAt: "",
          })),
        ),
    } as any,
    {
      markAcknowledged: overrides.markAcknowledged ??
        (() =>
          Promise.resolve({
            ...order,
            status: "acknowledged",
            acknowledgedAt: "2026-05-11T11:00:00.000Z",
          })),
      markShipped: overrides.markShipped ??
        (() =>
          Promise.resolve({
            ...order,
            status: "shipped",
            shippedAt: "2026-05-11T12:00:00.000Z",
          })),
      markCancelledBySupplier: overrides.markCancelled ??
        (() =>
          Promise.resolve({
            ...order,
            status: "cancelled",
            cancelledAt: "2026-05-11T12:00:00.000Z",
          })),
    } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER_A,
          legalName: "Wholesaler",
          tradingName: null,
          status: overrides.tenantStatus ?? "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
    {
      getOrder: () => Promise.resolve(sanitizedDetail),
    } as any,
    {
      appendEvent: (input: { eventType: string }) => {
        outboxEvents.push(input.eventType);
        return Promise.resolve({ id: "evt" } as never);
      },
    } as never,
    async (_entry, _opts) => {
      auditPurposes.push(_entry.purpose);
    },
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  return { service, outboxEvents, auditPurposes };
}

Deno.test("acknowledge: submitted → acknowledged with outbox", testOpts, async () => {
  const { service, outboxEvents } = buildService({});
  const result = await service.acknowledgeOrder(supplierAdmin, ORDER_ID);
  assertEquals(result.status, "acknowledged");
  assertEquals(outboxEvents, ["stock.supplier_order_acknowledged"]);
});

Deno.test("acknowledge: idempotent when already acknowledged", testOpts, async () => {
  const { service, outboxEvents } = buildService({
    order: { ...baseOrder("acknowledged"), acknowledgedAt: "2026-05-11T11:00:00.000Z" },
  });
  await service.acknowledgeOrder(supplierStaff, ORDER_ID);
  assertEquals(outboxEvents.length, 0);
});

Deno.test("acknowledge: rejects shipped status", testOpts, async () => {
  const { service } = buildService({ order: baseOrder("shipped") });
  try {
    await service.acknowledgeOrder(supplierAdmin, ORDER_ID);
    throw new Error("expected conflict");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "invalid_supplier_order_status");
  }
});

Deno.test("ship: acknowledged → shipped", testOpts, async () => {
  const { service, outboxEvents } = buildService({
    order: { ...baseOrder("acknowledged"), acknowledgedAt: "2026-05-11T11:00:00.000Z" },
  });
  await service.shipOrder(supplierAdmin, ORDER_ID, {
    carrier: "DHL",
    trackingNumber: "TRK-1",
  });
  assertEquals(outboxEvents, ["stock.supplier_order_shipped"]);
});

Deno.test("ship: rejects submitted (must acknowledge first)", testOpts, async () => {
  const { service } = buildService({ order: baseOrder("submitted") });
  try {
    await service.shipOrder(supplierAdmin, ORDER_ID, {});
    throw new Error("expected conflict");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "invalid_supplier_order_status");
  }
});

Deno.test("cancel: submitted order with no receipts", testOpts, async () => {
  const { service, outboxEvents } = buildService({ order: baseOrder("submitted") });
  await service.cancelOrder(supplierAdmin, ORDER_ID);
  assertEquals(outboxEvents, ["stock.supplier_order_cancelled"]);
});

Deno.test("cancel: rejects when lines partially received", testOpts, async () => {
  const { service } = buildService({
    order: baseOrder("acknowledged"),
    items: [{ quantityReceived: 2 }],
  });
  try {
    await service.cancelOrder(supplierAdmin, ORDER_ID);
    throw new Error("expected conflict");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "supplier_order_partially_received");
  }
});

Deno.test("inactive supplier tenant blocked", testOpts, async () => {
  const { service } = buildService({ tenantStatus: "suspended" });
  try {
    await service.acknowledgeOrder(supplierAdmin, ORDER_ID);
    throw new Error("expected forbidden");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "supplier_tenant_not_active");
  }
});

Deno.test("other supplier order not found", testOpts, async () => {
  const { service } = buildService({});
  const otherSupplier: SupplierActor = {
    ...supplierAdmin,
    supplierTenantId: SUPPLIER_B,
  };
  const readRepo = {
    findByIdForSupplier: () => Promise.resolve(null),
  };
  const svc = new SupplierOrderFulfillmentService(
    readRepo as any,
    {} as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER_B,
          legalName: "B",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
    { getOrder: () => Promise.resolve(sanitizedDetail) } as any,
  );
  try {
    await svc.acknowledgeOrder(otherSupplier, ORDER_ID);
    throw new Error("expected not found");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "supplier_order_not_found");
  }
});
