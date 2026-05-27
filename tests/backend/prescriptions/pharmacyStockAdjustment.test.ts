/**
 * Inventory PR B — PharmacyStockService adjustment + movements tests.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyStockService } from "../../../backend/modules/prescriptions/services/pharmacyStockService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyStockItem,
  StockMovement,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "66666666-6666-4666-8666-666666666666";
const OTHER_TENANT = "77777777-7777-4777-8777-777777777777";
const STOCK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const pharmacist: PrescriptionActor = {
  userId: "user-pharmacy",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "mem-1",
};

function fakeItem(overrides: Partial<PharmacyStockItem> = {}): PharmacyStockItem {
  return {
    id: STOCK_ID,
    pharmacyTenantId: TENANT,
    medicationCatalogId: null,
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP13",
    medicationName: "Test Med",
    activeSubstance: null,
    genericGroupCode: null,
    quantityAvailable: 10,
    quantityReserved: 2,
    reorderThreshold: 5,
    reorderQuantity: 20,
    availabilityStatus: "in_stock",
    supplierReference: null,
    expiryDate: null,
    batchNumber: "B1",
    unitCost: null,
    salePrice: null,
    reimbursementRate: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  };
}

function fakeMovement(overrides: Partial<StockMovement> = {}): StockMovement {
  return {
    id: "mov-1",
    pharmacyTenantId: TENANT,
    stockItemId: STOCK_ID,
    movementType: "manual_adjustment",
    quantityDelta: 5,
    reason: "manual_received: delivery",
    relatedOrderId: null,
    relatedSupplierOrderId: null,
    actorUserId: pharmacist.userId,
    metadata: {},
    createdAt: "2026-05-10T12:00:00.000Z",
    ...overrides,
  };
}

Deno.test("adjust: received stock increases available and writes movement", testOpts, async () => {
  let txUsed = false;
  const stockRepo = {
    findByIdForPharmacy: () => Promise.resolve(fakeItem()),
    adjustAvailableByDelta: (
      _id: string,
      _tenant: string,
      delta: number,
    ) =>
      Promise.resolve(fakeItem({ quantityAvailable: 10 + delta })),
    releaseReservation: () => Promise.resolve(null),
  };
  const movementRepo = {
    listByStockItem: () => Promise.resolve([]),
    insertMovement: () => Promise.resolve(fakeMovement({ quantityDelta: 5 })),
  };
  const auditFn = () => Promise.resolve();
  const txRunner = (async (fn) => {
    txUsed = true;
    return await fn({ query: async () => ({ rows: [] }) } as QueryRunner);
  }) as WithTransactionFn;

  const service = new PharmacyStockService(
    stockRepo as never,
    movementRepo as never,
    {} as never,
    {} as never,
    auditFn,
    txRunner,
  );

  const result = await service.adjust(pharmacist, STOCK_ID, {
    kind: "received",
    quantity: 5,
    note: "Delivery from wholesaler",
  });

  assertEquals(txUsed, true);
  assertEquals(result.quantitiesBefore.quantityAvailable, 10);
  assertEquals(result.quantitiesAfter.quantityAvailable, 15);
  assertEquals(result.movement.quantityDelta, 5);
});

Deno.test("adjust: rejects negative available", testOpts, async () => {
  const stockRepo = {
    findByIdForPharmacy: () => Promise.resolve(fakeItem({ quantityAvailable: 2 })),
    adjustAvailableByDelta: () => Promise.resolve(null),
    releaseReservation: () => Promise.resolve(null),
  };
  const movementRepo = {
    listByStockItem: () => Promise.resolve([]),
    insertMovement: () => Promise.resolve(fakeMovement()),
  };
  const service = new PharmacyStockService(
    stockRepo as never,
    movementRepo as never,
    {} as never,
    {} as never,
    async () => {},
    (async (fn: (r: QueryRunner) => Promise<unknown>) =>
      await fn({ query: async () => ({ rows: [] }) } as QueryRunner)) as WithTransactionFn,
  );

  const err = await assertRejects(
    () =>
      service.adjust(pharmacist, STOCK_ID, {
        kind: "damaged",
        quantity: 5,
        note: "Broken pack",
      }),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "negative_stock_not_allowed");
});

Deno.test("adjust: wrong tenant returns stock_item_not_found", testOpts, async () => {
  const stockRepo = {
    findByIdForPharmacy: (_id: string, tenantId: string) =>
      Promise.resolve(tenantId === TENANT ? fakeItem() : null),
    adjustAvailableByDelta: () => Promise.resolve(fakeItem()),
    releaseReservation: () => Promise.resolve(null),
  };
  const movementRepo = {
    listByStockItem: () => Promise.resolve([]),
    insertMovement: () => Promise.resolve(fakeMovement()),
  };
  const service = new PharmacyStockService(stockRepo as never, movementRepo as never);

  const err = await assertRejects(
    () =>
      service.adjust(
        { ...pharmacist, tenantId: OTHER_TENANT },
        STOCK_ID,
        { kind: "received", quantity: 1, note: "test" },
      ),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "stock_item_not_found");
});

Deno.test("adjust: patient role forbidden", testOpts, async () => {
  const service = new PharmacyStockService({} as never, {} as never);
  const err = await assertRejects(
    () =>
      service.adjust(
        { ...pharmacist, role: "patient" },
        STOCK_ID,
        { kind: "received", quantity: 1, note: "test" },
      ),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test("adjust: doctor lacks pharmacy.stock.adjust capability", testOpts, async () => {
  const service = new PharmacyStockService({} as never, {} as never);
  const err = await assertRejects(
    () =>
      service.adjust(
        { ...pharmacist, role: "doctor" },
        STOCK_ID,
        { kind: "received", quantity: 1, note: "test" },
      ),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test("listMovements: doctor lacks pharmacy.stock.read capability", testOpts, async () => {
  const service = new PharmacyStockService({} as never, {} as never);
  const err = await assertRejects(
    () => service.listMovements({ ...pharmacist, role: "doctor" }, STOCK_ID),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test("listMovements: returns history for tenant stock item", testOpts, async () => {
  const stockRepo = {
    findByIdForPharmacy: () => Promise.resolve(fakeItem()),
  };
  const movementRepo = {
    listByStockItem: () =>
      Promise.resolve([
        fakeMovement({ id: "m1" }),
        fakeMovement({ id: "m2", movementType: "damaged", quantityDelta: -1 }),
      ]),
  };
  const service = new PharmacyStockService(stockRepo as never, movementRepo as never);

  const result = await service.listMovements(pharmacist, STOCK_ID, {});
  assertEquals(result.movements.length, 2);
  assertEquals(result.stockItem.id, STOCK_ID);
});

Deno.test("adjust: movement insert failure aborts transaction", testOpts, async () => {
  const stockRepo = {
    findByIdForPharmacy: () => Promise.resolve(fakeItem()),
    adjustAvailableByDelta: () => Promise.resolve(fakeItem({ quantityAvailable: 15 })),
    releaseReservation: () => Promise.resolve(null),
  };
  const movementRepo = {
    listByStockItem: () => Promise.resolve([]),
    insertMovement: () => Promise.reject(new Error("insert failed")),
  };
  let rolled = false;
  const txRunner = (async (fn) => {
    try {
      return await fn({ query: async () => ({ rows: [] }) } as QueryRunner);
    } catch (e) {
      rolled = true;
      throw e;
    }
  }) as WithTransactionFn;
  const service = new PharmacyStockService(
    stockRepo as never,
    movementRepo as never,
    {} as never,
    {} as never,
    async () => {},
    txRunner,
  );

  await assertRejects(
    () =>
      service.adjust(pharmacist, STOCK_ID, {
        kind: "received",
        quantity: 5,
        note: "should roll back",
      }),
    Error,
    "insert failed",
  );
  assertEquals(rolled, true);
});
