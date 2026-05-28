/**
 * Supplier catalog + procurement foundation — activate/deactivate and pharmacy catalog scope.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierCatalogService } from "../../../backend/modules/supplier/services/supplierCatalogService.ts";
import { PharmacySupplierService } from "../../../backend/modules/prescriptions/services/pharmacySupplierService.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const SUPPLIER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUPPLIER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PHARMACY = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PRODUCT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const supplierActor: SupplierActor = {
  userId: "11111111-1111-4111-8111-111111111111",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER_A,
  membershipId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
};

const pharmacyActor: PrescriptionActor = {
  userId: "22222222-2222-4222-8222-222222222222",
  role: "pharmacist",
  tenantId: PHARMACY,
  membershipId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
};

Deno.test("activateProduct sets status active", async () => {
  const updates: unknown[] = [];
  const service = new SupplierCatalogService(
    {
      findByIdForSupplier: async () => ({
        id: PRODUCT,
        supplierTenantId: SUPPLIER_A,
        medicationCatalogId: null,
        supplierSku: "SKU-1",
        displayName: "Test",
        description: null,
        unitPrice: "10.0000",
        currency: "EUR",
        minimumOrderQuantity: 1,
        packSize: 1,
        availabilityStatus: "available",
        regulatoryType: "otc",
        visibility: "b2b_supplier_catalogue",
        status: "draft",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
      update: async (_id: string, _tid: string, patch: { status?: string }) => {
        updates.push(patch);
        return {
          id: PRODUCT,
          supplierTenantId: SUPPLIER_A,
          medicationCatalogId: null,
          supplierSku: "SKU-1",
          displayName: "Test",
          description: null,
          unitPrice: "10.0000",
          currency: "EUR",
          minimumOrderQuantity: 1,
          packSize: 1,
          availabilityStatus: "available",
          regulatoryType: "otc",
          visibility: "b2b_supplier_catalogue",
          status: "active",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      },
    } as never,
    {
      findByTenantId: async () => ({ tenantId: SUPPLIER_A, status: "active", legalName: "S", tradingName: null }),
    } as never,
    async () => {},
    async (fn) => await fn({ query: async () => ({ rows: [] }) } as never),
  );

  const result = await service.activateProduct(supplierActor, PRODUCT);
  assertEquals(result.status, "active");
  assertEquals((updates[0] as { status: string }).status, "active");
});

Deno.test("getSupplierCatalog requires supplierTenantId filter", async () => {
  const service = new PharmacySupplierService(
    undefined,
    undefined,
    undefined,
    undefined,
    {
      searchForPharmacy: async (pharmacyId: string, filters: { supplierTenantId?: string | null }) => {
        assertEquals(pharmacyId, PHARMACY);
        assertEquals(filters.supplierTenantId, SUPPLIER_A);
        return [];
      },
    } as never,
  );

  const result = await service.getSupplierCatalog(pharmacyActor, SUPPLIER_A);
  assertEquals(result.supplierTenantId, SUPPLIER_A);
  assertEquals(result.items.length, 0);
});

Deno.test("getSupplierCatalog rejects invalid supplier uuid", async () => {
  const service = new PharmacySupplierService();
  await assertRejects(
    () => service.getSupplierCatalog(pharmacyActor, "not-a-uuid"),
  );
});
