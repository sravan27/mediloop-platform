/**
 * Phase 2 PR 6b — repository tests for the webhook ledger and the
 * PR 6b additions to PaymentProviderRecordRepository, PharmacyOrderRepository,
 * PharmacyStockRepository, and StockMovementRepository.
 *
 * Postgres is stubbed; we assert what SQL each repo emits, not what
 * real Postgres returns. The route+service tests cover the
 * higher-level behaviour.
 */

import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { StripeWebhookEventRepository } from "../../../backend/modules/prescriptions/repositories/stripeWebhookEventRepository.ts";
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

const EVENT_ROW = {
  event_id: "evt_test_111",
  event_type: "checkout.session.completed",
  provider: "stripe",
  status: "received",
  raw_payload: '{"id":"evt_test_111","type":"checkout.session.completed"}',
  attempt_count: 0,
  last_error: null,
  received_at: "2026-05-14T01:00:00.000Z",
  processed_at: null,
  updated_at: "2026-05-14T01:00:00.000Z",
} as const;

// ---------------------------------------------------------------------------
// StripeWebhookEventRepository
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "tryInsertReceived — first delivery: INSERT ... ON CONFLICT DO NOTHING returns row, inserted=true",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...EVENT_ROW }] }));
    try {
      const repo = new StripeWebhookEventRepository();
      const result = await repo.tryInsertReceived({
        eventId: "evt_test_111",
        eventType: "checkout.session.completed",
        rawPayload: { id: "evt_test_111", type: "checkout.session.completed" },
      });
      assertStrictEquals(result.inserted, true);
      assertStrictEquals(result.row.eventId, "evt_test_111");
      assertStrictEquals(result.row.status, "received");
      assertStrictEquals(result.row.attemptCount, 0);
      // Only ONE query (the INSERT) because RETURNING returned a row.
      assertStrictEquals(stub.captured.length, 1);
      assert(stub.captured[0].sql.includes("ON CONFLICT (event_id) DO NOTHING"));
      assert(stub.captured[0].sql.includes("RETURNING"));
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "tryInsertReceived — duplicate delivery: INSERT returns nothing, follow-up SELECT returns existing row, inserted=false",
  async fn() {
    let call = 0;
    const stub = stubPostgresQuery((sql) => {
      call++;
      if (call === 1) {
        assert(sql.includes("ON CONFLICT (event_id) DO NOTHING"));
        return { rows: [] };
      }
      assert(sql.includes("SELECT"));
      return {
        rows: [{
          ...EVENT_ROW,
          status: "processed",
          processed_at: "2026-05-14T01:01:00.000Z",
          attempt_count: 1,
        }],
      };
    });
    try {
      const repo = new StripeWebhookEventRepository();
      const result = await repo.tryInsertReceived({
        eventId: "evt_test_111",
        eventType: "checkout.session.completed",
        rawPayload: { id: "evt_test_111" },
      });
      assertStrictEquals(result.inserted, false);
      assertStrictEquals(result.row.status, "processed");
      assertStrictEquals(result.row.attemptCount, 1);
      assertStrictEquals(stub.captured.length, 2);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "tryInsertReceived — duplicate but follow-up SELECT returns no row -> throws (race anomaly)",
  async fn() {
    let call = 0;
    const stub = stubPostgresQuery(() => {
      call++;
      return { rows: [] };
    });
    try {
      const repo = new StripeWebhookEventRepository();
      let threw = false;
      try {
        await repo.tryInsertReceived({
          eventId: "evt_test_222",
          eventType: "checkout.session.completed",
          rawPayload: {},
        });
      } catch (err) {
        threw = true;
        assert(
          (err instanceof Error ? err.message : "").includes("missing after ON CONFLICT"),
        );
      }
      assertStrictEquals(threw, true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markProcessed — UPDATE WHERE event_id AND status IN ('received','failed'); sets processed_at, increments attempt_count",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...EVENT_ROW,
        status: "processed",
        processed_at: "2026-05-14T01:01:00.000Z",
        attempt_count: 1,
      }],
    }));
    try {
      const repo = new StripeWebhookEventRepository();
      const row = await repo.markProcessed("evt_test_111");
      assertStrictEquals(row?.status, "processed");
      assertStrictEquals(row?.attemptCount, 1);
      const sql = stub.captured[0].sql;
      assert(sql.includes("UPDATE stripe_webhook_events"));
      assert(sql.includes("SET status        = 'processed'"));
      assert(sql.includes("processed_at  = now()"));
      assert(sql.includes("attempt_count = attempt_count + 1"));
      assert(sql.includes("status IN ('received', 'failed')"));
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markProcessed — already-processed (no rows affected) -> returns null",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StripeWebhookEventRepository();
      const row = await repo.markProcessed("evt_test_111");
      assertStrictEquals(row, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markFailed — UPDATE with truncated error message at 1024 chars; increments attempt_count",
  async fn() {
    const longError = "x".repeat(2000);
    const stub = stubPostgresQuery((_sql, params) => ({
      rows: [{
        ...EVENT_ROW,
        status: "failed",
        last_error: String(params[1]),
        attempt_count: 1,
      }],
    }));
    try {
      const repo = new StripeWebhookEventRepository();
      const row = await repo.markFailed("evt_test_111", longError);
      assertStrictEquals(row?.status, "failed");
      assertStrictEquals(row?.lastError?.length, 1024);
      assertStrictEquals(stub.captured[0].params[1], "x".repeat(1024));
      assert(stub.captured[0].sql.includes("status IN ('received', 'failed')"));
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "findById — SELECT WHERE event_id LIMIT 1",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...EVENT_ROW }] }));
    try {
      const repo = new StripeWebhookEventRepository();
      const row = await repo.findById("evt_test_111");
      assertStrictEquals(row?.eventId, "evt_test_111");
      assertEquals(stub.captured[0].params, ["evt_test_111"]);
      assert(stub.captured[0].sql.includes("LIMIT 1"));
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PaymentProviderRecordRepository — PR 6b additions
// ---------------------------------------------------------------------------

const PAYMENT_RECORD_ROW = {
  id: "aa111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  order_id: "bb222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  patient_id: "cc333333-cccc-4ccc-8ccc-cccccccccccc",
  pharmacy_tenant_id: "dd444444-dddd-4ddd-8ddd-dddddddddddd",
  provider: "stripe",
  provider_record_id: "cs_test_123",
  provider_record_kind: "checkout_session",
  status: "succeeded",
  amount: "42.50",
  refunded_amount: "0",
  currency_code: "EUR",
  metadata: '{"paymentIntentId":"pi_test_999"}',
  authorized_at: null,
  succeeded_at: "2026-05-14T01:05:00.000Z",
  failed_at: null,
  cancelled_at: null,
  refunded_at: null,
  created_at: "2026-05-14T01:00:00.000Z",
  updated_at: "2026-05-14T01:05:00.000Z",
} as const;

Deno.test({
  ...testOpts,
  name:
    "markSucceeded — UPDATE WHERE id AND status IN open-statuses; stamps paymentIntentId in metadata",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...PAYMENT_RECORD_ROW }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.markSucceeded("rec-1", {
        paymentIntentId: "pi_test_999",
      });
      assertStrictEquals(row?.status, "succeeded");
      const sql = stub.captured[0].sql;
      assert(sql.includes("SET status       = 'succeeded'"));
      assert(sql.includes("succeeded_at = now()"));
      assert(sql.includes("jsonb_build_object('paymentIntentId'"));
      assert(
        sql.includes("status IN ('requires_action', 'pending', 'authorized')"),
      );
      assertEquals(stub.captured[0].params, ["rec-1", "pi_test_999"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markSucceeded — no paymentIntentId: omits metadata patch but still UPDATEs",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...PAYMENT_RECORD_ROW, metadata: "{}" }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.markSucceeded("rec-1");
      assertStrictEquals(row?.status, "succeeded");
      const sql = stub.captured[0].sql;
      assert(!sql.includes("paymentIntentId"));
      assertEquals(stub.captured[0].params, ["rec-1"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markSucceeded — already terminal (no rows) -> returns null",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.markSucceeded("rec-1", { paymentIntentId: "pi_x" });
      assertStrictEquals(row, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markFailed — UPDATE WHERE id AND status IN open-statuses; stamps failureReason in metadata",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...PAYMENT_RECORD_ROW,
        status: "failed",
        succeeded_at: null,
        failed_at: "2026-05-14T01:06:00.000Z",
        metadata: '{"failureReason":"card_declined"}',
      }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.markFailed("rec-1", {
        failureReason: "card_declined",
      });
      assertStrictEquals(row?.status, "failed");
      const sql = stub.captured[0].sql;
      assert(sql.includes("SET status    = 'failed'"));
      assert(sql.includes("failed_at = now()"));
      assert(sql.includes("jsonb_build_object('failureReason'"));
      assertEquals(stub.captured[0].params, ["rec-1", "card_declined"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markExpired — UPDATE to cancelled with metadata.failureReason='expired'",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        ...PAYMENT_RECORD_ROW,
        status: "cancelled",
        succeeded_at: null,
        cancelled_at: "2026-05-14T01:07:00.000Z",
        metadata: '{"failureReason":"expired"}',
      }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.markExpired("rec-1");
      assertStrictEquals(row?.status, "cancelled");
      const sql = stub.captured[0].sql;
      assert(sql.includes("SET status       = 'cancelled'"));
      assert(sql.includes("cancelled_at = now()"));
      assert(sql.includes("'failureReason', 'expired'"));
      assertEquals(stub.captured[0].params, ["rec-1"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "findOpenByProviderRecordId — SELECT WHERE provider AND provider_record_id AND status IN open-statuses LIMIT 1",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...PAYMENT_RECORD_ROW, status: "pending", succeeded_at: null }],
    }));
    try {
      const repo = new PaymentProviderRecordRepository();
      const row = await repo.findOpenByProviderRecordId("stripe", "cs_test_123");
      assertStrictEquals(row?.providerRecordId, "cs_test_123");
      const sql = stub.captured[0].sql;
      assert(sql.includes("WHERE provider = $1"));
      assert(sql.includes("AND provider_record_id = $2"));
      assert(
        sql.includes("AND status IN ('requires_action', 'pending', 'authorized')"),
      );
      assert(sql.includes("LIMIT 1"));
      assertEquals(stub.captured[0].params, ["stripe", "cs_test_123"]);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PharmacyOrderRepository — PR 6b additions
// ---------------------------------------------------------------------------

const ORDER_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  prescription_id: "22222222-2222-4222-8222-222222222222",
  refill_request_id: null,
  pharmacy_tenant_id: "33333333-3333-4333-8333-333333333333",
  created_by_membership_id: null,
  patient_id: "44444444-4444-4444-8444-444444444444",
  status: "paid",
  partial_order_reason: null,
  payment_id: "55555555-5555-4555-8555-555555555555",
  total_amount: "75.00",
  reimbursed_amount: "0",
  patient_due_amount: "75.00",
  currency_code: "EUR",
  assembled_at: "2026-05-14T00:55:00.000Z",
  assembled_by_membership_id: null,
  locked_for_payment_at: "2026-05-14T01:00:00.000Z",
  locked_by_membership_id: null,
  created_at: "2026-05-14T00:50:00.000Z",
  updated_at: "2026-05-14T01:08:00.000Z",
  paid_at: "2026-05-14T01:08:00.000Z",
  cancelled_at: null,
  cancellation_reason: null,
} as const;

Deno.test({
  ...testOpts,
  name:
    "markPaid — UPDATE WHERE id AND status='awaiting_payment'; sets paid_at, payment_id",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [{ ...ORDER_ROW }] }));
    try {
      const repo = new PharmacyOrderRepository();
      const row = await repo.markPaid("order-1", { paymentRecordId: "rec-1" });
      assertStrictEquals(row?.status, "paid");
      assertStrictEquals(row?.paymentId, "55555555-5555-4555-8555-555555555555");
      const sql = stub.captured[0].sql;
      assert(sql.includes("SET status     = 'paid'"));
      assert(sql.includes("paid_at    = now()"));
      assert(sql.includes("payment_id = $2"));
      assert(sql.includes("status = 'awaiting_payment'"));
      assertEquals(stub.captured[0].params, ["order-1", "rec-1"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "markPaid — already paid (no rows affected) -> returns null (treated as no-op by service)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyOrderRepository();
      const row = await repo.markPaid("order-1", { paymentRecordId: "rec-1" });
      assertStrictEquals(row, null);
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// PharmacyStockRepository — PR 6b additions
// ---------------------------------------------------------------------------

const STOCK_ROW = {
  id: "stock-1",
  pharmacy_tenant_id: "tenant-1",
  medication_code: "CIS-12345",
  medication_code_system: "fr-cis",
  medication_name: "Doliprane 500mg",
  active_substance: "paracetamol",
  generic_group_code: null,
  quantity_available: "70",
  quantity_reserved: "0",
  reorder_threshold: "10",
  reorder_quantity: "50",
  availability_status: "in_stock",
  expiry_date: null,
  unit_cost: "1.20",
  sale_price: "2.50",
  reimbursement_rate: null,
  created_at: "2026-05-13T00:00:00.000Z",
  updated_at: "2026-05-14T01:08:00.000Z",
} as const;

Deno.test({
  ...testOpts,
  name:
    "finalizeReservation — quantity_reserved -= qty (no change to available); guarded WHERE quantity_reserved >= qty",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...STOCK_ROW, quantity_reserved: "0", quantity_available: "70" }],
    }));
    try {
      const repo = new PharmacyStockRepository();
      const row = await repo.finalizeReservation("stock-1", "tenant-1", 30);
      assertStrictEquals(row?.id, "stock-1");
      const sql = stub.captured[0].sql;
      assert(sql.includes("UPDATE pharmacy_stock_items"));
      assert(sql.includes("SET quantity_reserved  = quantity_reserved - $3"));
      // Crucially, quantity_available is NOT touched here.
      assert(!sql.includes("SET quantity_available"));
      assert(!sql.match(/quantity_available\s*=\s*quantity_available/));
      assert(sql.includes("AND quantity_reserved >= $3"));
      assertEquals(stub.captured[0].params, ["stock-1", "tenant-1", 30]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "finalizeReservation — quantity <= 0 short-circuits (no SQL emitted)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new PharmacyStockRepository();
      const r1 = await repo.finalizeReservation("stock-1", "tenant-1", 0);
      const r2 = await repo.finalizeReservation("stock-1", "tenant-1", -5);
      assertStrictEquals(r1, null);
      assertStrictEquals(r2, null);
      assertStrictEquals(stub.captured.length, 0);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "releaseReservation — quantity_reserved -= qty AND quantity_available += qty; guarded WHERE quantity_reserved >= qty",
  async fn() {
    const stub = stubPostgresQuery(() => ({
      rows: [{ ...STOCK_ROW, quantity_reserved: "0", quantity_available: "100" }],
    }));
    try {
      const repo = new PharmacyStockRepository();
      const row = await repo.releaseReservation("stock-1", "tenant-1", 30);
      assertStrictEquals(row?.id, "stock-1");
      const sql = stub.captured[0].sql;
      assert(sql.includes("quantity_reserved  = quantity_reserved  - $3"));
      assert(sql.includes("quantity_available = quantity_available + $3"));
      assert(sql.includes("AND quantity_reserved >= $3"));
    } finally {
      stub.restore();
    }
  },
});

// ---------------------------------------------------------------------------
// StockMovementRepository — PR 6b additions
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "recordDispensed — INSERT movement_type='sold' with quantity_delta=0; metadata includes paymentRecordId + quantityDispensed",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StockMovementRepository();
      await repo.recordDispensed({
        pharmacyTenantId: "tenant-1",
        stockItemId: "stock-1",
        quantity: 30,
        orderId: "order-1",
        paymentRecordId: "rec-1",
      });
      assertStrictEquals(stub.captured.length, 1);
      const { sql, params } = stub.captured[0];
      assert(sql.includes("INSERT INTO stock_movements"));
      assert(sql.includes("'sold'"));
      // quantity_delta is hard-coded to 0 (inventory effect already
      // booked at reservation time; this row is audit-only).
      assert(/'sold',\s*0,/.test(sql));
      assertEquals(params[0], "tenant-1");
      assertEquals(params[1], "stock-1");
      assertEquals(params[2], "dispensed_for_paid_order:order-1");
      assertEquals(params[3], "order-1");
      const metadata = JSON.parse(String(params[4]));
      assertStrictEquals(metadata.paymentRecordId, "rec-1");
      assertStrictEquals(metadata.quantityDispensed, 30);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "recordReleased — INSERT movement_type='reservation_released' with positive quantity_delta; reason captures payment_failed vs checkout_expired",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StockMovementRepository();
      await repo.recordReleased({
        pharmacyTenantId: "tenant-1",
        stockItemId: "stock-1",
        quantity: 30,
        orderId: "order-1",
        reason: "checkout_expired",
      });
      const { sql, params } = stub.captured[0];
      assert(sql.includes("'reservation_released'"));
      // Positive delta — Math.abs always wins.
      assertEquals(params[2], 30);
      assertEquals(params[3], "reservation_released:checkout_expired:order-1");
      assertEquals(params[4], "order-1");
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "recordReleased — payment_failed reason produces matching canonical reason string",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const repo = new StockMovementRepository();
      await repo.recordReleased({
        pharmacyTenantId: "tenant-1",
        stockItemId: "stock-1",
        quantity: 10,
        orderId: "order-2",
        reason: "payment_failed",
      });
      assertEquals(
        stub.captured[0].params[3],
        "reservation_released:payment_failed:order-2",
      );
    } finally {
      stub.restore();
    }
  },
});
