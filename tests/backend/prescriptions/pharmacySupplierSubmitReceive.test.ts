/**
 * Supplier order submit / receive flow tests.
 */

// deno-lint-ignore-file no-explicit-any

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacySupplierService } from "../../../backend/modules/prescriptions/services/pharmacySupplierService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  SupplierOrder,
  SupplierOrderItem,
} from "../../../backend/modules/prescriptions/types/pharmacy.ts";
const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT_A = "66666666-6666-4666-8666-666666666666";
const TENANT_B = "77777777-7777-4777-8777-777777777777";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const LINE_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const STOCK_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const owner: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacy_owner",
  tenantId: TENANT_A,
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

const pharmacist: PrescriptionActor = {
  ...owner,
  role: "pharmacist",
};

function draftOrder(): SupplierOrder {
  return {
    id: ORDER_ID,
    pharmacyTenantId: TENANT_A,
    supplierId: null,
    status: "draft",
    expectedDeliveryDate: null,
    createdByUserId: owner.userId,
    notes: null,
    createdAt: "2026-05-10T12:00:00.000Z",
    updatedAt: "2026-05-10T12:00:00.000Z",
    submittedAt: null,
    acknowledgedAt: null,
    shippedAt: null,
    shipmentCarrier: null,
    shipmentTrackingNumber: null,
    receivedAt: null,
    deliveredAt: null,
    cancelledAt: null,
  };
}

function orderLine(): SupplierOrderItem {
  return {
    id: LINE_ID,
    supplierOrderId: ORDER_ID,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Paracetamol 500mg",
    quantityOrdered: 10,
    quantityReceived: 0,
    unitCost: null,
    expectedDeliveryDate: null,
    b2bSupplierProductId: null,
    supplierSku: null,
    packSize: null,
    currency: null,
    regulatoryType: null,
    createdAt: "2026-05-10T12:00:00.000Z",
  };
}

function stockItem(qty: number) {
  return {
    id: STOCK_ID,
    pharmacyTenantId: TENANT_A,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13" as const,
    medicationName: "Paracetamol 500mg",
    activeSubstance: null,
    genericGroupCode: null,
    quantityAvailable: qty,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 20,
    availabilityStatus: "in_stock" as const,
    supplierReference: null,
    expiryDate: null,
    batchNumber: null,
    unitCost: null,
    salePrice: null,
    reimbursementRate: null,
    createdAt: "2026-05-10T12:00:00.000Z",
    updatedAt: "2026-05-10T12:00:00.000Z",
  };
}

Deno.test("submit: draft order becomes submitted with outbox event", testOpts, async () => {
  const outboxEvents: string[] = [];
  let order = draftOrder();
  const line = orderLine();

  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: (_id: string, tenantId: string) =>
        Promise.resolve(tenantId === TENANT_A ? order : null),
      listItemsForOrder: () => Promise.resolve([line]),
      markSubmitted: (_id: string, _tenant: string, submittedAt: string) => {
        order = { ...order, status: "submitted", submittedAt };
        return Promise.resolve(order);
      },
    } as never,
    {} as never,
    {} as never,
    {} as never,
    { processStockItem: () => Promise.resolve({ outcome: "skipped_not_low" }) } as never,
    {
      appendEvent: (input: { eventType: string }) => {
        outboxEvents.push(input.eventType);
        return Promise.resolve({ id: "outbox-1" } as never);
      },
    } as never,
    async () => {},
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.submitSupplierOrder(owner, ORDER_ID);
  assertEquals(result.order.status, "submitted");
  assertEquals(outboxEvents, ["stock.supplier_order_submitted"]);
});

Deno.test("submit: rejects non-draft status", testOpts, async () => {
  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: () =>
        Promise.resolve({ ...draftOrder(), status: "submitted" }),
      listItemsForOrder: () => Promise.resolve([orderLine()]),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async () => {},
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  try {
    await service.submitSupplierOrder(owner, ORDER_ID);
    throw new Error("expected conflict");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "invalid_supplier_order_status");
  }
});

Deno.test("submit: pharmacist forbidden", testOpts, async () => {
  const service = new PharmacySupplierService();
  try {
    await service.submitSupplierOrder(pharmacist, ORDER_ID);
    throw new Error("expected forbidden");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "missing_pharmacy_capability");
  }
});

Deno.test("receive: updates stock and records movement", testOpts, async () => {
  const outboxEvents: string[] = [];
  let movements = 0;
  let order: SupplierOrder = {
    ...draftOrder(),
    status: "submitted",
    submittedAt: "2026-05-11T10:00:00.000Z",
  };
  const line = orderLine();
  let listCalls = 0;

  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: (_id: string, tenantId: string) =>
        Promise.resolve(tenantId === TENANT_A ? order : null),
      listItemsForOrder: () => {
        listCalls++;
        if (listCalls === 1) return Promise.resolve([{ ...line }]);
        return Promise.resolve([{ ...line, quantityReceived: 10 }]);
      },
      incrementItemQuantityReceived: () =>
        Promise.resolve({ ...line, quantityReceived: 10 }),
      updateOrderReceiveStatus: () => {
        order = { ...order, status: "received", receivedAt: "2026-05-12T10:00:00.000Z" };
        return Promise.resolve(order);
      },
    } as never,
    {
      adjustAvailableByDelta: (_id: string, _tenant: string, delta: number) =>
        Promise.resolve(stockItem(4 + delta)),
      findByIdForPharmacy: () => Promise.resolve(stockItem(14)),
      findPrimaryStockItemByMedication: () => Promise.resolve(stockItem(4)),
    } as never,
    {
      recordSupplierOrderReceived: () => {
        movements++;
        return Promise.resolve({} as never);
      },
    } as never,
    {} as never,
    { processStockItem: () => Promise.resolve({ outcome: "cleared" }) } as never,
    {
      appendEvent: (input: { eventType: string }) => {
        outboxEvents.push(input.eventType);
        return Promise.resolve({ id: "outbox-2" } as never);
      },
    } as never,
    async () => {},
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.receiveSupplierOrder(pharmacist, ORDER_ID, {});
  assertEquals(result.order.status, "received");
  assertEquals(result.stockImpacts.length, 1);
  assertEquals(result.stockImpacts[0].quantityAvailableBefore, 4);
  assertEquals(result.stockImpacts[0].quantityAvailableAfter, 14);
  assertEquals(result.stockImpacts[0].quantityReceived, 10);
  assertEquals(movements, 1);
  assertEquals(outboxEvents, ["stock.supplier_order_received"]);
});

Deno.test("receive: wrong tenant blocked", testOpts, async () => {
  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: (_id: string, tenantId: string) =>
        Promise.resolve(tenantId === TENANT_A ? draftOrder() : null),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async () => {},
    (async (fn) => fn({ query: async () => ({ rows: [] }) })) as import("../../../backend/modules/prescriptions/services/prescriptionService.ts").WithTransactionFn,
  );

  try {
    await service.receiveSupplierOrder(
      { ...owner, tenantId: TENANT_B },
      ORDER_ID,
      {},
    );
    throw new Error("expected not found");
  } catch (e) {
    assert(e instanceof PrescriptionServiceError);
    assertEquals((e as PrescriptionServiceError).code, "supplier_order_not_found");
  }
});

Deno.test("receive: does not create supplier orders (only receives existing)", testOpts, async () => {
  let createCalled = false;
  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: () =>
        Promise.resolve({ ...draftOrder(), status: "submitted" }),
      listItemsForOrder: () => Promise.resolve([orderLine()]),
      createDraft: () => {
        createCalled = true;
        return Promise.resolve({} as never);
      },
      incrementItemQuantityReceived: () =>
        Promise.resolve({ ...orderLine(), quantityReceived: 10 }),
      updateOrderReceiveStatus: () =>
        Promise.resolve({ ...draftOrder(), status: "received" }),
    } as never,
    {
      adjustAvailableByDelta: (_id: string, _t: string, d: number) =>
        Promise.resolve(stockItem(1 + d)),
      findByIdForPharmacy: () => Promise.resolve(stockItem(11)),
      findPrimaryStockItemByMedication: () => Promise.resolve(stockItem(1)),
    } as never,
    { recordSupplierOrderReceived: () => Promise.resolve({} as never) } as never,
    {} as never,
    {} as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async () => {},
    (async (fn) => fn({ query: async () => ({ rows: [] }) })) as import("../../../backend/modules/prescriptions/services/prescriptionService.ts").WithTransactionFn,
  );

  await service.receiveSupplierOrder(pharmacist, ORDER_ID, {});
  assertEquals(createCalled, false);
});

Deno.test("receive: allows shipped status (supplier fulfilment)", testOpts, async () => {
  let order: SupplierOrder = {
    ...draftOrder(),
    status: "shipped",
    submittedAt: "2026-05-11T10:00:00.000Z",
    shippedAt: "2026-05-11T14:00:00.000Z",
  };
  const line = orderLine();

  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: () => Promise.resolve(order),
      listItemsForOrder: () => Promise.resolve([line]),
      incrementItemQuantityReceived: () =>
        Promise.resolve({ ...line, quantityReceived: 10 }),
      updateOrderReceiveStatus: () => {
        order = { ...order, status: "received", receivedAt: "2026-05-12T10:00:00.000Z" };
        return Promise.resolve(order);
      },
    } as never,
    {
      adjustAvailableByDelta: (_id: string, _t: string, d: number) =>
        Promise.resolve(stockItem(2 + d)),
      findByIdForPharmacy: () => Promise.resolve(stockItem(12)),
      findPrimaryStockItemByMedication: () => Promise.resolve(stockItem(2)),
    } as never,
    { recordSupplierOrderReceived: () => Promise.resolve({} as never) } as never,
    {} as never,
    {} as never,
    { appendEvent: () => Promise.resolve({ id: "x" } as never) } as never,
    async () => {},
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.receiveSupplierOrder(pharmacist, ORDER_ID, {});
  assertEquals(result.order.status, "received");
});

Deno.test("routes: no marketplace or catalog paths in supplier module", testOpts, () => {
  const source = Deno.readTextFileSync(
    new URL("../../../backend/modules/prescriptions/routes/pharmacySupplier.ts", import.meta.url),
  );
  assert(!source.includes("/api/catalog"));
  assert(!source.includes("marketplace"));
  assert(!source.includes("cart"));
});
