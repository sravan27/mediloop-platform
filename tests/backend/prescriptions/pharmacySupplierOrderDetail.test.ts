/**
 * Supplier order GET detail enrichment (actors + stock receipts).
 */

// deno-lint-ignore-file no-explicit-any

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacySupplierService } from "../../../backend/modules/prescriptions/services/pharmacySupplierService.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT = "66666666-6666-4666-8666-666666666666";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const owner: PrescriptionActor = {
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "pharmacy_owner",
  tenantId: TENANT,
  membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

Deno.test("getSupplierOrder: returns actors and stock receipts", testOpts, async () => {
  const service = new PharmacySupplierService(
    {} as never,
    {
      findByIdForPharmacy: () =>
        Promise.resolve({
          id: ORDER_ID,
          pharmacyTenantId: TENANT,
          supplierId: null,
          status: "partially_received",
          expectedDeliveryDate: null,
          createdByUserId: owner.userId,
          notes: null,
          createdAt: "2026-05-10T12:00:00.000Z",
          updatedAt: "2026-05-12T12:00:00.000Z",
          submittedAt: "2026-05-11T12:00:00.000Z",
          receivedAt: null,
          cancelledAt: null,
        }),
      listItemsForOrder: () =>
        Promise.resolve([
          {
            id: "line-1",
            supplierOrderId: ORDER_ID,
            medicationCode: "3400930000000",
            medicationCodeSystem: "CIP13",
            medicationName: "Paracetamol",
            quantityOrdered: 10,
            quantityReceived: 4,
            unitCost: null,
            expectedDeliveryDate: null,
            createdAt: "2026-05-10T12:00:00.000Z",
          },
        ]),
      listAuditEventsForOrder: () =>
        Promise.resolve([
          {
            purpose: "pharmacy.supplier_order_submitted",
            actorUserId: owner.userId,
            createdAt: "2026-05-11T12:00:00.000Z",
          },
        ]),
    } as never,
    {
      findByIdForPharmacy: () =>
        Promise.resolve({
          id: "stock-1",
          pharmacyTenantId: TENANT,
          medicationCode: "3400930000000",
          medicationCodeSystem: "CIP13",
          medicationName: "Paracetamol",
          activeSubstance: null,
          genericGroupCode: null,
          quantityAvailable: 14,
          quantityReserved: 0,
          reorderThreshold: 5,
          reorderQuantity: 20,
          availabilityStatus: "in_stock",
          supplierReference: null,
          expiryDate: null,
          batchNumber: null,
          unitCost: null,
          salePrice: null,
          reimbursementRate: null,
          createdAt: "2026-05-10T12:00:00.000Z",
          updatedAt: "2026-05-12T12:00:00.000Z",
        }),
    } as never,
    {
      listBySupplierOrder: () =>
        Promise.resolve([
          {
            id: "mov-1",
            pharmacyTenantId: TENANT,
            stockItemId: "stock-1",
            movementType: "supplier_order_received",
            quantityDelta: 4,
            actorUserId: owner.userId,
            metadata: { supplierOrderItemId: "line-1" },
            createdAt: "2026-05-12T12:00:00.000Z",
          },
        ]),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    async () => {},
    async (fn) => fn({ query: async () => ({ rows: [] }) } as never),
  );

  const detail = await service.getSupplierOrder(owner, ORDER_ID);
  assertEquals(detail.actors.createdByUserId, owner.userId);
  assertEquals(detail.actors.submittedByUserId, owner.userId);
  assertEquals(detail.stockReceipts.length, 1);
  assertEquals(detail.stockReceipts[0].quantityReceived, 4);
});
