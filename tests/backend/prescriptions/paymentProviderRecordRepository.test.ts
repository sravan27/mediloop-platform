/**
 * Phase 2 PR 6a — repository tests for PaymentProviderRecordRepository,
 * the PR 6a additions to PharmacyOrderRepository, the new
 * reservation methods on PharmacyStockRepository, and
 * StockMovementRepository.
 *
 * Postgres is stubbed; we assert what SQL the repos emit, not what
 * real Postgres returns. End-to-end shape correctness is covered
 * by the smoke test once everything is wired together.
 */

import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PaymentProviderRecordRepository } from "../../../backend/modules/prescriptions/repositories/paymentProviderRecordRepository.ts";
import { PharmacyOrderRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyOrderRepository.ts";
import { PharmacyStockRepository } from "../../../backend/modules/prescriptions/repositories/pharmacyStockRepository.ts";
import { StockMovementRepository } from "../../../backend/modules/prescriptions/repositories/stockMovementRepository.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedQuery {
  sql: string;
  params: unknown[];
}
function stubPostgresQuery(
  responder: (
    sql: string,
    params: unknown[],
  ) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql, params) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query =
        original;
    },
  };
}

const PAYMENT_RECORD_ROW = {
  id: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  order_id: "bb222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  patient_id: "cc333333-cccc-4ccc-8ccc-cccccccccccc",
  pharmacy_tenant_id: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
  provider: "stripe",
  provider_record_id: "cs_test_123",
  provider_record_kind: "checkout_session",
  status: "pending",
  amount: "42.50",
  refunded_amount: "0",
  currency_code: "EUR",
  metadata: '{"checkoutUrl":"https://stripe.test/cs_test_123"}',
  authorized_at: null,
  succeeded_at: null,
  failed_at: null,
  cancelled_at: null,
  refunded_at: null,
  created_at: "2026-05-14T01:00:00.000Z",
  updated_at: "2026-05-14T01:00:00.000Z",
} as const;

// ---------------------------------------------------------------------------
// PaymentProviderRecordRepository
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "findOpenForOrder — SELECT WHERE order_id AND status IN open-statuses, LIMIT 1",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...PAYMENT_RECORD_ROW }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.findOpenForOrder(PAYMENT_RECORD_ROW.order_id);
      assertStrictEquals(row?.status, "pending");
      assertStrictEquals(row?.providerRecordId, "cs_test_123");
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("WHERE order_id = $1"), true);
      assertEquals(sql.includes("'requires_action'"), true);
      assertEquals(sql.includes("'pending'"), true);
      assertEquals(sql.includes("'authorized'"), true);
      assertEquals(sql.includes("LIMIT 1"), true);
      assertEquals(stub.captured[0].params, [PAYMENT_RECORD_ROW.order_id]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findOpenForOrder — returns null on empty",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.findOpenForOrder("nope");
      assertStrictEquals(row, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "create — INSERT with all 10 columns; metadata cast to ::jsonb; returns mapped record",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...PAYMENT_RECORD_ROW }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const result = await repo.create({
        orderId: PAYMENT_RECORD_ROW.order_id,
        patientId: PAYMENT_RECORD_ROW.patient_id,
        pharmacyTenantId: PAYMENT_RECORD_ROW.pharmacy_tenant_id,
        provider: "stripe",
        providerRecordId: "cs_test_123",
        providerRecordKind: "checkout_session",
        status: "pending",
        amount: 42.5,
        currencyCode: "EUR",
        metadata: { checkoutUrl: "https://stripe.test/cs_test_123" },
      });
      assertStrictEquals(result.providerRecordId, "cs_test_123");
      assertStrictEquals(
        result.metadata.checkoutUrl,
        "https://stripe.test/cs_test_123",
      );
      const sql = stub.captured[0].sql;
      assertEquals(
        sql.includes("INSERT INTO payment_provider_records"),
        true,
      );
      assertEquals(sql.includes("$10::jsonb"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markCancelled — UPDATE status='cancelled' guarded WHERE id AND status IN open-statuses; returns null on no row",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const result = await repo.markCancelled(PAYMENT_RECORD_ROW.id);
      assertStrictEquals(result, null);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("SET status       = 'cancelled'"), true);
      assertEquals(sql.includes("cancelled_at = now()"), true);
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("'requires_action'"), true);
      assertEquals(sql.includes("'pending'"), true);
      assertEquals(sql.includes("'authorized'"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "markCancelled — returns mapped row on update success",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...PAYMENT_RECORD_ROW,
        status: "cancelled",
        cancelled_at: "2026-05-14T01:05:00.000Z",
      }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const result = await repo.markCancelled(PAYMENT_RECORD_ROW.id);
      assertStrictEquals(result?.status, "cancelled");
      assertStrictEquals(result?.cancelledAt, "2026-05-14T01:05:00.000Z");
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PharmacyOrderRepository — PR 6a additions
// ---------------------------------------------------------------------------

const ORDER_ROW = {
  id: "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
  prescription_id: "11111111-1111-4111-8111-111111111111",
  refill_request_id: null,
  pharmacy_tenant_id: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
  created_by_membership_id: "ff666666-ffff-4fff-8fff-ffffffffffff",
  patient_id: "cc333333-cccc-4ccc-8ccc-cccccccccccc",
  status: "awaiting_payment",
  partial_order_reason: null,
  payment_id: null,
  total_amount: "42.50",
  reimbursed_amount: "0",
  patient_due_amount: "42.50",
  currency_code: "EUR",
  assembled_at: "2026-05-14T00:00:00.000Z",
  assembled_by_membership_id: "ff666666-ffff-4fff-8fff-ffffffffffff",
  locked_for_payment_at: "2026-05-14T01:00:00.000Z",
  locked_by_membership_id: "ff666666-ffff-4fff-8fff-ffffffffffff",
  created_at: "2026-05-14T00:00:00.000Z",
  updated_at: "2026-05-14T01:00:00.000Z",
  paid_at: null,
  cancelled_at: null,
  cancellation_reason: null,
} as const;

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — UPDATE SET status='awaiting_payment' guarded WHERE status='draft'; snapshots totals + locked_for_payment_at=now()",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...ORDER_ROW }] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.lockForPayment(ORDER_ROW.id, {
        totalAmount: 42.5,
        reimbursedAmount: 0,
        patientDueAmount: 42.5,
        currencyCode: "EUR",
        lockedByMembershipId: ORDER_ROW.locked_by_membership_id,
      });
      assertStrictEquals(result?.status, "awaiting_payment");
      assertStrictEquals(result?.lockedForPaymentAt, "2026-05-14T01:00:00.000Z");
      assertStrictEquals(
        result?.lockedByMembershipId,
        ORDER_ROW.locked_by_membership_id,
      );

      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("UPDATE pharmacy_orders"), true);
      assertEquals(sql.includes("SET status                   = 'awaiting_payment'"), true);
      assertEquals(sql.includes("locked_for_payment_at    = now()"), true);
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("AND status = 'draft'"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "lockForPayment — returns null when no row matched draft guard",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      const result = await repo.lockForPayment("any", {
        totalAmount: 0,
        reimbursedAmount: 0,
        patientDueAmount: 0,
        currencyCode: "EUR",
        lockedByMembershipId: null,
      });
      assertStrictEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "setItemStockAssignment — UPDATE stock_item_id + COALESCE unit_price, guarded WHERE stock_item_id IS NULL",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      await repo.setItemStockAssignment("item-1", "stock-1", 3.4);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("UPDATE pharmacy_order_items"), true);
      assertEquals(sql.includes("SET stock_item_id = $2"), true);
      assertEquals(sql.includes("unit_price    = COALESCE(unit_price, $3)"), true);
      assertEquals(sql.includes("AND stock_item_id IS NULL"), true);
      assertEquals(stub.captured[0].params, ["item-1", "stock-1", 3.4]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "setItemUnitPriceIfMissing — UPDATE unit_price guarded WHERE unit_price IS NULL",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      await repo.setItemUnitPriceIfMissing("item-2", 5.0);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("UPDATE pharmacy_order_items"), true);
      assertEquals(sql.includes("SET unit_price = $2"), true);
      assertEquals(sql.includes("WHERE id = $1"), true);
      assertEquals(sql.includes("AND unit_price IS NULL"), true);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PharmacyStockRepository — PR 6a additions
// ---------------------------------------------------------------------------

const STOCK_ROW = {
  id: "ss777777-ssss-4sss-8sss-ssssssssssss",
  pharmacy_tenant_id: ORDER_ROW.pharmacy_tenant_id,
  medication_code: "MED-EXACT",
  medication_code_system: "CIS",
  medication_name: "Doliprane 1000mg",
  active_substance: "paracetamol",
  generic_group_code: "GRP-PARA-1000",
  quantity_available: "200",
  quantity_reserved: "0",
  reorder_threshold: "5",
  reorder_quantity: "50",
  availability_status: "in_stock",
  expiry_date: "2027-01-01",
  unit_cost: "1.0",
  sale_price: "2.5",
  reimbursement_rate: "65",
  created_at: "2026-05-13T00:00:00.000Z",
  updated_at: "2026-05-13T00:00:00.000Z",
} as const;

Deno.test({
  ...testOpts,
  name:
    "reserveQuantity — guarded UPDATE WHERE quantity_available >= qty; bumps reserved and drops available",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...STOCK_ROW,
        quantity_available: "190",
        quantity_reserved: "10",
      }],
    }));
    try {
      const repo = new PharmacyStockRepository();
      const result = await repo.reserveQuantity(
        STOCK_ROW.id,
        ORDER_ROW.pharmacy_tenant_id,
        10,
      );
      assertStrictEquals(result?.quantityAvailable, 190);
      assertStrictEquals(result?.quantityReserved, 10);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("UPDATE pharmacy_stock_items"), true);
      assertEquals(sql.includes("quantity_available = quantity_available - $3"), true);
      assertEquals(sql.includes("quantity_reserved  = quantity_reserved  + $3"), true);
      assertEquals(sql.includes("AND quantity_available >= $3"), true);
      assertEquals(stub.captured[0].params, [
        STOCK_ROW.id,
        ORDER_ROW.pharmacy_tenant_id,
        10,
      ]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "reserveQuantity — returns null when quantity <= 0 (no DB call)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyStockRepository();
      const result = await repo.reserveQuantity("x", "y", 0);
      assertStrictEquals(result, null);
      assertEquals(stub.captured.length, 0);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "reserveQuantity — returns null when guard fails (insufficient stock)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyStockRepository();
      const result = await repo.reserveQuantity("x", "y", 5);
      assertStrictEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "findExactInPharmacyForReservation — SELECT highest available batch matching code + codeSystem + qty",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...STOCK_ROW }] }));
    try {
      const repo = new PharmacyStockRepository();
      const result = await repo.findExactInPharmacyForReservation(
        ORDER_ROW.pharmacy_tenant_id,
        "MED-EXACT",
        "CIS",
        10,
      );
      assertStrictEquals(result?.id, STOCK_ROW.id);
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("AND medication_code = $2"), true);
      assertEquals(sql.includes("AND medication_code_system = $3"), true);
      assertEquals(sql.includes("AND quantity_available >= $4"), true);
      assertEquals(sql.includes("ORDER BY quantity_available DESC"), true);
      assertEquals(sql.includes("LIMIT 1"), true);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// StockMovementRepository
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "recordReservation — INSERT movement_type='reserved_for_order'; negative quantity_delta; reason canonicalised",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StockMovementRepository();
      await repo.recordReservation({
        pharmacyTenantId: ORDER_ROW.pharmacy_tenant_id,
        stockItemId: STOCK_ROW.id,
        quantity: 10,
        orderId: ORDER_ROW.id,
        actorUserId: ORDER_ROW.created_by_membership_id,
      });
      const sql = stub.captured[0].sql;
      assertEquals(sql.includes("INSERT INTO stock_movements"), true);
      assertEquals(sql.includes("'reserved_for_order'"), true);
      // quantity_delta is the 3rd param; should always be negative.
      assertStrictEquals(stub.captured[0].params[2], -10);
      // reason is the 4th param; canonical "reserved_for_order:<orderId>"
      assertStrictEquals(
        stub.captured[0].params[3],
        `reserved_for_order:${ORDER_ROW.id}`,
      );
      // related_order_id is the 5th param
      assertStrictEquals(stub.captured[0].params[4], ORDER_ROW.id);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "recordReservation — positive input quantity is still stored as negative delta",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StockMovementRepository();
      await repo.recordReservation({
        pharmacyTenantId: ORDER_ROW.pharmacy_tenant_id,
        stockItemId: STOCK_ROW.id,
        quantity: 7,
        orderId: ORDER_ROW.id,
        actorUserId: null,
      });
      assertStrictEquals(stub.captured[0].params[2], -7);
    } finally {
      stub.restore();
    }
  },
});
