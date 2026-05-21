/**
 * Inventory PR A — PharmacyStockService unit tests.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacyStockService } from "../../../backend/modules/prescriptions/services/pharmacyStockService.ts";
import {
  PharmacyStockRepository,
  type PharmacyStockInventoryFilters,
} from "../../../backend/modules/prescriptions/repositories/pharmacyStockRepository.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PHARMACY_A = "66666666-6666-4666-8666-666666666666";

const pharmacist: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacist",
  tenantId: PHARMACY_A,
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

Deno.test("list: scopes repository to actor tenant", testOpts, async () => {
  let tenantId: string | undefined;
  let filters: PharmacyStockInventoryFilters | undefined;

  const repo = {
    listInventoryForPharmacy(
      pharmacyTenantId: string,
      f: PharmacyStockInventoryFilters,
    ) {
      tenantId = pharmacyTenantId;
      filters = f;
      return Promise.resolve([]);
    },
    countInventoryForPharmacy: () => Promise.resolve(0),
  } as unknown as PharmacyStockRepository;

  const service = new PharmacyStockService(repo);
  await service.list(pharmacist, { search: "amox", lowStock: "true" });

  assertEquals(tenantId, PHARMACY_A);
  assertEquals(filters?.search, "amox");
  assertEquals(filters?.lowStockOnly, true);
});

Deno.test("list: patient role is forbidden", testOpts, async () => {
  const repo = {
    listInventoryForPharmacy: () => Promise.resolve([]),
    countInventoryForPharmacy: () => Promise.resolve(0),
  } as unknown as PharmacyStockRepository;
  const service = new PharmacyStockService(repo);

  const err = await assertRejects(
    () =>
      service.list({
        ...pharmacist,
        role: "patient",
      }),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test("list: doctor lacks pharmacy.stock.read capability", testOpts, async () => {
  const repo = {
    listInventoryForPharmacy: () => Promise.resolve([]),
    countInventoryForPharmacy: () => Promise.resolve(0),
  } as unknown as PharmacyStockRepository;
  const service = new PharmacyStockService(repo);

  const err = await assertRejects(
    () =>
      service.list({
        ...pharmacist,
        role: "doctor",
      }),
    PrescriptionServiceError,
  );
  assertEquals(err.code, "role_cannot_access_pharmacy");
});

Deno.test("list: pharmacy_owner has stock.read capability", testOpts, async () => {
  let called = false;
  const repo = {
    listInventoryForPharmacy: () => {
      called = true;
      return Promise.resolve([]);
    },
    countInventoryForPharmacy: () => Promise.resolve(0),
  } as unknown as PharmacyStockRepository;
  const service = new PharmacyStockService(repo);

  await service.list({ ...pharmacist, role: "pharmacy_owner" });
  assertEquals(called, true);
});

Deno.test("list: invalid status filter is 400", testOpts, async () => {
  const repo = {
    listInventoryForPharmacy: () => Promise.resolve([]),
    countInventoryForPharmacy: () => Promise.resolve(0),
  } as unknown as PharmacyStockRepository;
  const service = new PharmacyStockService(repo);

  const badStatus = await assertRejects(
    () => service.list(pharmacist, { status: "marketplace_product" }),
    PrescriptionServiceError,
  );
  assertEquals(badStatus.code, "invalid_stock_status");
});
