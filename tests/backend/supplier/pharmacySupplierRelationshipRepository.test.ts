/**
 * Pharmacy ↔ supplier relationship repository — unit tests with mock querier.
 */

// deno-lint-ignore-file no-explicit-any

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PharmacySupplierRelationshipRepository } from "../../../backend/modules/supplier/repositories/pharmacySupplierRelationshipRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PHARMACY = "11111111-1111-4111-8111-111111111111";
const SUPPLIER = "22222222-2222-4222-8222-222222222222";

Deno.test("isActiveRelationship returns true only for active status", testOpts, async () => {
  const repo = new PharmacySupplierRelationshipRepository();
  const mock = {
    query: (_sql: string, _params: unknown[]) =>
      Promise.resolve({
        rows: [{
          pharmacy_tenant_id: PHARMACY,
          supplier_tenant_id: SUPPLIER,
          status: "active",
          buyer_account_code: "PH-001",
          requested_by_user_id: null,
          approved_by_user_id: null,
          requested_at: "2026-05-16T10:00:00.000Z",
          approved_at: "2026-05-16T11:00:00.000Z",
          suspended_at: null,
          created_at: "2026-05-16T10:00:00.000Z",
          updated_at: "2026-05-16T11:00:00.000Z",
        }],
      }),
  };

  const active = await repo.isActiveRelationship(PHARMACY, SUPPLIER, mock as any);
  assertEquals(active, true);
});

Deno.test("isActiveRelationship returns false for pending", testOpts, async () => {
  const repo = new PharmacySupplierRelationshipRepository();
  const mock = {
    query: () =>
      Promise.resolve({
        rows: [{
          pharmacy_tenant_id: PHARMACY,
          supplier_tenant_id: SUPPLIER,
          status: "pending",
          buyer_account_code: null,
          requested_by_user_id: null,
          approved_by_user_id: null,
          requested_at: "2026-05-16T10:00:00.000Z",
          approved_at: null,
          suspended_at: null,
          created_at: "2026-05-16T10:00:00.000Z",
          updated_at: "2026-05-16T10:00:00.000Z",
        }],
      }),
  };

  const active = await repo.isActiveRelationship(PHARMACY, SUPPLIER, mock as any);
  assertEquals(active, false);
});
