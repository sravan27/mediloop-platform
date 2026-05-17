/**
 * SupplierOrderViewService unit tests.
 */

// deno-lint-ignore-file no-explicit-any

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SupplierOrderViewService } from "../../../backend/modules/supplier/services/supplierOrderViewService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const SUPPLIER = "22222222-2222-4222-8222-222222222222";
const PHARMACY = "11111111-1111-4111-8111-111111111111";

const actor: SupplierActor = {
  userId: "user-1",
  role: "supplier_admin",
  supplierTenantId: SUPPLIER,
  membershipId: "mem-1",
};

Deno.test("listOrders returns sanitized items without notes", testOpts, async () => {
  const service = new SupplierOrderViewService(
    {
      listForSupplier: () =>
        Promise.resolve([{
          id: "order-1",
          pharmacyTenantId: PHARMACY,
          supplierId: SUPPLIER,
          status: "submitted",
          expectedDeliveryDate: null,
          createdByUserId: "hidden-user",
          notes: "internal pharmacy note",
          createdAt: "2026-05-10T12:00:00.000Z",
          updatedAt: "2026-05-11T10:00:00.000Z",
          submittedAt: "2026-05-11T10:00:00.000Z",
          receivedAt: null,
          cancelledAt: null,
          pharmacyDisplayName: "Pharmacy A",
          lineCount: 2,
        }]),
    } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "Wholesaler",
          tradingName: null,
          status: "active",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
    {
      findByPair: () =>
        Promise.resolve({
          pharmacyTenantId: PHARMACY,
          supplierTenantId: SUPPLIER,
          status: "active",
          buyerAccountCode: "BUY-99",
          requestedByUserId: null,
          approvedByUserId: null,
          requestedAt: "",
          approvedAt: null,
          suspendedAt: null,
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
  );

  const { items } = await service.listOrders(actor);
  assertEquals(items.length, 1);
  assertEquals(items[0].pharmacyDisplayName, "Pharmacy A");
  assertEquals(items[0].buyerAccountCode, "BUY-99");
  const serialized = JSON.stringify(items[0]);
  assertEquals(serialized.includes("notes"), false);
  assertEquals(serialized.includes("createdByUserId"), false);
});

Deno.test("suspended supplier profile blocked", testOpts, async () => {
  const service = new SupplierOrderViewService(
    { listForSupplier: () => Promise.resolve([]) } as any,
    {
      findByTenantId: () =>
        Promise.resolve({
          tenantId: SUPPLIER,
          legalName: "Wholesaler",
          tradingName: null,
          status: "suspended",
          createdAt: "",
          updatedAt: "",
        }),
    } as any,
    { findByPair: () => Promise.resolve(null) } as any,
  );

  try {
    await service.listOrders(actor);
    throw new Error("expected forbidden");
  } catch (e) {
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals((e as PrescriptionServiceError).code, "supplier_tenant_not_active");
  }
});
