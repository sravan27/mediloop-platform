/**
 * Pharmacy stock from medication catalog — service unit tests.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyStockCatalogService } from "../../../backend/modules/prescriptions/services/pharmacyStockCatalogService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { MedicationCatalogRow } from "../../../backend/modules/medication/repositories/medicationCatalogRepository.ts";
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
const CATALOG_ID = "88888888-8888-4888-8888-888888888888";
const STOCK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const pharmacist: PrescriptionActor = {
  userId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  role: "pharmacist",
  tenantId: TENANT,
  membershipId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
};

const doctor: PrescriptionActor = {
  ...pharmacist,
  role: "doctor",
};

const bdpmCatalog: MedicationCatalogRow = {
  id: CATALOG_ID,
  code: "3400930000000",
  codeSystem: "CIP13",
  name: "Doliprane 500 mg",
  normalizedDisplayName: "Doliprane 500 mg",
  activeSubstance: "PARACETAMOL",
  dosageForm: "comprimé",
  strength: "500 mg",
  genericGroupCode: "GRP-PARA",
  isActive: true,
  prescriptionRequired: false,
  requiresSecureFlow: false,
  isControlled: false,
  atcCode: "N02BE01",
  sourceSystem: "BDPM",
  sourceIdentifier: null,
};

const controlledCatalog: MedicationCatalogRow = {
  ...bdpmCatalog,
  id: "99999999-9999-4999-8999-999999999999",
  code: "9999999999999",
  prescriptionRequired: true,
  requiresSecureFlow: true,
  isControlled: true,
  normalizedDisplayName: "Morphine 10 mg",
};
function fakeStock(overrides: Partial<PharmacyStockItem> = {}): PharmacyStockItem {
  return {
    id: STOCK_ID,
    pharmacyTenantId: TENANT,
    medicationCatalogId: CATALOG_ID,
    medicationCode: bdpmCatalog.code,
    medicationCodeSystem: bdpmCatalog.codeSystem,
    medicationName: bdpmCatalog.normalizedDisplayName!,
    activeSubstance: bdpmCatalog.activeSubstance,
    genericGroupCode: bdpmCatalog.genericGroupCode,
    quantityAvailable: 12,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 10,
    availabilityStatus: "in_stock",
    supplierReference: null,
    expiryDate: null,
    batchNumber: "LOT-A",
    unitCost: null,
    salePrice: null,
    reimbursementRate: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

function fakeMovement(): StockMovement {
  return {
    id: "mov-1",
    pharmacyTenantId: TENANT,
    stockItemId: STOCK_ID,
    movementType: "initial_stock",
    quantityDelta: 12,
    reason: "initial_stock:medication_catalog",
    relatedOrderId: null,
    relatedSupplierOrderId: null,
    actorUserId: pharmacist.userId,
    metadata: {},
    createdAt: "2026-05-10T12:00:00.000Z",
  };
}

function stubTx(): WithTransactionFn {
  return async (fn) =>
    await fn({ query: async () => ({ rows: [] }) } as QueryRunner);
}

Deno.test("createFromCatalog: pharmacist creates stock + initial movement + audit", testOpts, async () => {
  let auditPurpose: string | undefined;
  let inserted = false;
  let movementType: string | undefined;

  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const stockRepo = {
    findActiveByMedicationAndBatch: () => Promise.resolve(null),
    insertStockItem: () => {
      inserted = true;
      return Promise.resolve(fakeStock());
    },
  };
  const movementRepo = {
    insertMovement: (input: { movementType: string }) => {
      movementType = input.movementType;
      return Promise.resolve(fakeMovement());
    },
  };
  const auditFn = (event: { purpose?: string }) => {
    auditPurpose = event.purpose;
    return Promise.resolve();
  };

  const service = new PharmacyStockCatalogService(
    stockRepo as never,
    catalogRepo as never,
    movementRepo as never,
    { processStockItem: () => Promise.resolve({ outcome: "skipped_not_low" }) } as never,
    auditFn,
    stubTx(),
  );

  const result = await service.createFromMedicationCatalog(pharmacist, {
    medicationCatalogId: CATALOG_ID,
    quantityAvailable: 12,
    batchNumber: "LOT-A",
  });

  assertEquals(inserted, true);
  assertEquals(movementType, "initial_stock");
  assertEquals(auditPurpose, "pharmacy_stock_from_medication_catalog");
  assertEquals(result.stockItem.quantityAvailable, 12);
  assertEquals(result.catalog.code, bdpmCatalog.code);
});

Deno.test("createFromCatalog: rejects doctor role", testOpts, async () => {
  const service = new PharmacyStockCatalogService();
  await assertRejects(
    () =>
      service.createFromMedicationCatalog(doctor, {
        medicationCatalogId: CATALOG_ID,
        quantityAvailable: 1,
      }),
    PrescriptionServiceError,
    "pharmacy staff",
  );
});

Deno.test("createFromCatalog: rejects negative quantity", testOpts, async () => {
  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const service = new PharmacyStockCatalogService(
    {} as never,
    catalogRepo as never,
  );

  await assertRejects(
    () =>
      service.createFromMedicationCatalog(pharmacist, {
        medicationCatalogId: CATALOG_ID,
        quantityAvailable: -1,
      }),
    PrescriptionServiceError,
    "negative",
  );
});

Deno.test("createFromCatalog: duplicate batch conflict", testOpts, async () => {
  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const stockRepo = {
    findActiveByMedicationAndBatch: () => Promise.resolve(fakeStock()),
  };
  const service = new PharmacyStockCatalogService(
    stockRepo as never,
    catalogRepo as never,
  );

  await assertRejects(
    () =>
      service.createFromMedicationCatalog(pharmacist, {
        medicationCatalogId: CATALOG_ID,
        quantityAvailable: 5,
        batchNumber: "LOT-A",
      }),
    PrescriptionServiceError,
    "already exists",
  );
});

Deno.test("createFromCatalog: controlled medicine allowed with warnings", testOpts, async () => {
  const catalogRepo = {
    findById: () => Promise.resolve(controlledCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const stockRepo = {
    findActiveByMedicationAndBatch: () => Promise.resolve(null),
    insertStockItem: (_input: { availabilityStatus: string }) =>
      Promise.resolve(
        fakeStock({
          availabilityStatus: "controlled_stock_requires_validation",
          medicationCatalogId: controlledCatalog.id,
        }),
      ),
  };
  const movementRepo = {
    insertMovement: () => Promise.resolve(fakeMovement()),
  };

  const service = new PharmacyStockCatalogService(
    stockRepo as never,
    catalogRepo as never,
    movementRepo as never,
    { processStockItem: () => Promise.resolve({ outcome: "skipped_not_low" }) } as never,
    () => Promise.resolve(),
    stubTx(),
  );

  const result = await service.createFromMedicationCatalog(pharmacist, {
    medicationCatalogId: controlledCatalog.id,
    quantityAvailable: 3,
  });

  assertEquals(
    result.stockItem.availabilityStatus,
    "controlled_stock_requires_validation",
  );
  assertEquals(result.warnings.includes("controlled_substance_private_stock"), true);
});

Deno.test("createFromCatalog: expired batch blocked without confirmation", testOpts, async () => {
  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const service = new PharmacyStockCatalogService(
    {} as never,
    catalogRepo as never,
  );

  await assertRejects(
    () =>
      service.createFromMedicationCatalog(pharmacist, {
        medicationCatalogId: CATALOG_ID,
        quantityAvailable: 1,
        expiryDate: "2020-01-01",
      }),
    PrescriptionServiceError,
    "expired",
  );
});

Deno.test("linkMedicationCatalog: preserves quantities, updates link", testOpts, async () => {
  let linkCalled = false;
  const existing = fakeStock({
    medicationCatalogId: null,
    quantityAvailable: 7,
    quantityReserved: 2,
  });
  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const stockRepo = {
    findByIdForPharmacy: (_id: string, tenantId: string) =>
      Promise.resolve(tenantId === TENANT ? existing : null),
    linkMedicationCatalog: () => {
      linkCalled = true;
      return Promise.resolve(
        fakeStock({
          medicationCatalogId: CATALOG_ID,
          quantityAvailable: 7,
          quantityReserved: 2,
        }),
      );
    },
  };

  const service = new PharmacyStockCatalogService(
    stockRepo as never,
    catalogRepo as never,
    {} as never,
    { processStockItem: () => Promise.resolve({ outcome: "skipped_not_low" }) } as never,
    () => Promise.resolve(),
    stubTx(),
  );

  const result = await service.linkMedicationCatalog(pharmacist, STOCK_ID, {
    medicationCatalogId: CATALOG_ID,
  });

  assertEquals(linkCalled, true);
  assertEquals(result.stockItem.quantityAvailable, 7);
  assertEquals(result.stockItem.quantityReserved, 2);
  assertEquals(result.stockItem.medicationCatalogId, CATALOG_ID);
});

Deno.test("linkMedicationCatalog: wrong tenant not found", testOpts, async () => {
  const stockRepo = {
    findByIdForPharmacy: (_id: string, tenantId: string) =>
      Promise.resolve(tenantId === OTHER_TENANT ? fakeStock() : null),
  };
  const catalogRepo = {
    findById: () => Promise.resolve(bdpmCatalog),
    findByCode: () => Promise.resolve(null),
  };
  const service = new PharmacyStockCatalogService(
    stockRepo as never,
    catalogRepo as never,
  );

  await assertRejects(
    () =>
      service.linkMedicationCatalog(pharmacist, STOCK_ID, {
        medicationCatalogId: CATALOG_ID,
      }),
    PrescriptionServiceError,
    "not exist",
  );
});
