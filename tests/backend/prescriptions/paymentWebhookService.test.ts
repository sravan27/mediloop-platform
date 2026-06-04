/**
 * Phase 2 PR 6b — unit tests for PaymentWebhookService.
 *
 * Everything below the service (repos, outbox, tx) is stubbed so we
 * exercise the orchestrator in isolation. Topics covered:
 *
 *   - idempotency: duplicate event_id -> `{ outcome: "duplicate" }`,
 *     NO domain side effects
 *   - unhandled event types: marked processed, `{ outcome: "ignored" }`,
 *     no domain side effects
 *   - paid path (checkout.session.completed): mark record succeeded,
 *     mark order paid, finalize stock per line, emit order.paid
 *   - paid path (payment_intent.succeeded): lookup by orderId, same
 *     effects as session.completed
 *   - paid path with no order metadata: no-op, ledger still marked
 *     processed (Stripe shouldn't retry)
 *   - paid path with already-paid order (status guard): no-op
 *   - paid path skips lines with no stockItemId or zero quantity
 *   - paid path: finalizeReservation returns null -> still records
 *     audit-only stock_movements row tagged with a warning
 *   - failed path (payment_intent.payment_failed): mark record failed,
 *     release stock per line, emit order.payment_failed
 *   - expired path (checkout.session.expired): mark record expired
 *     (cancelled), release stock, reason="checkout_expired"
 *   - handler throws -> outcome=failed, ledger marked failed
 */

import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PaymentWebhookService } from "../../../backend/modules/prescriptions/services/paymentWebhookService.ts";
import type {
  PaymentProviderRecord,
  PaymentWebhookInput,
  PharmacyOrder,
  PharmacyOrderItem,
  StripeWebhookEventRow,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Constants + factories
// ---------------------------------------------------------------------------

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const PHARMACY_TENANT = "44444444-4444-4444-8444-444444444444";
const RECORD_ID = "55555555-5555-4555-8555-555555555555";
const STOCK_A = "aa000000-0000-4000-8000-000000000001";
const STOCK_B = "bb000000-0000-4000-8000-000000000002";
const ORDER_ITEM_A = "cc000000-0000-4000-8000-000000000001";
const ORDER_ITEM_B = "cc000000-0000-4000-8000-000000000002";
const EVT = "evt_test_111";

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: null,
    patientId: PATIENT_ID,
    status: "awaiting_payment",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: 75,
    reimbursedAmount: 0,
    patientDueAmount: 75,
    currencyCode: "EUR",
    assembledAt: "2026-05-13T04:00:00.000Z",
    assembledByMembershipId: null,
    lockedForPaymentAt: "2026-05-13T05:00:00.000Z",
    lockedByMembershipId: null,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-13T05:00:00.000Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakeOrderItem(
  overrides: Partial<PharmacyOrderItem> = {},
): PharmacyOrderItem {
  return {
    id: ORDER_ITEM_A,
    orderId: ORDER_ID,
    prescriptionItemId: "rx-item-1",
    stockItemId: STOCK_A,
    dispensedMedicationCode: "CIS-12345",
    dispensedMedicationName: "Doliprane 500mg",
    isGenericSubstitution: false,
    quantity: 30,
    unitPrice: 2.5,
    reimbursementRate: null,
    status: "dispensed",
    unavailableReason: null,
    patientChoice: null,
    createdAt: "2026-05-13T04:30:00.000Z",
    ...overrides,
  };
}

function fakeRecord(
  overrides: Partial<PaymentProviderRecord> = {},
): PaymentProviderRecord {
  return {
    id: RECORD_ID,
    orderId: ORDER_ID,
    patientId: PATIENT_ID,
    pharmacyTenantId: PHARMACY_TENANT,
    provider: "stripe",
    providerRecordId: "cs_test_999",
    providerRecordKind: "checkout_session",
    status: "pending",
    amount: 75,
    refundedAmount: 0,
    currencyCode: "EUR",
    metadata: {},
    authorizedAt: null,
    succeededAt: null,
    failedAt: null,
    cancelledAt: null,
    refundedAt: null,
    createdAt: "2026-05-13T05:00:00.000Z",
    updatedAt: "2026-05-13T05:00:00.000Z",
    ...overrides,
  };
}

function fakeLedgerRow(overrides: Partial<StripeWebhookEventRow> = {}): StripeWebhookEventRow {
  return {
    eventId: EVT,
    eventType: "checkout.session.completed",
    provider: "stripe",
    status: "received",
    rawPayload: {},
    attemptCount: 0,
    lastError: null,
    receivedAt: "2026-05-14T01:00:00.000Z",
    processedAt: null,
    updatedAt: "2026-05-14T01:00:00.000Z",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Mock factory
// ---------------------------------------------------------------------------

interface MockCalls {
  ledgerInsert: Array<{ eventId: string; eventType: string }>;
  ledgerProcessed: string[];
  ledgerFailed: Array<{ eventId: string; error: string }>;
  recordSucceeded: Array<{ id: string; paymentIntentId: string | null | undefined }>;
  recordFailed: Array<{ id: string; failureReason: string | null | undefined }>;
  recordExpired: string[];
  recordLookupBySession: Array<{ provider: string; providerRecordId: string }>;
  recordLookupByOrder: string[];
  orderFindById: string[];
  orderListItems: string[];
  orderMarkPaid: Array<{ orderId: string; paymentRecordId: string }>;
  stockFinalize: Array<{ stockItemId: string; quantity: number }>;
  stockRelease: Array<{ stockItemId: string; quantity: number }>;
  stockDispensed: Array<{ stockItemId: string; quantity: number; paymentRecordId: string; metadata?: Record<string, unknown> }>;
  stockReleased: Array<{ stockItemId: string; quantity: number; reason: string }>;
  outbox: Array<{ eventType: string; payload: Record<string, unknown> }>;
  tx: { started: number };
  /** Captured structured audit-log entries (added in PR 6b hardening). */
  audit: Array<Record<string, unknown>>;
  lifecycle: Array<{ method: string; orderId: string; args?: Record<string, unknown> }>;
  recordRefunded: Array<{ id: string; refundId?: string | null }>;
  recordSucceededLookup: string[];
}

interface MakeServiceOpts {
  /** Result for tryInsertReceived; default = inserted=true. */
  ledgerInsertResult?: { inserted: boolean; row: StripeWebhookEventRow };
  /** Result for findOpenByProviderRecordId. */
  recordBySession?: PaymentProviderRecord | null;
  /** Result for findOpenForOrder. */
  recordByOrder?: PaymentProviderRecord | null;
  /** What orderRepo.findById returns. */
  order?: PharmacyOrder | null;
  /** What orderRepo.listItems returns. */
  items?: PharmacyOrderItem[];
  /** What orderRepo.markPaid returns. Default: a "paid" version of `order`. */
  markPaidReturns?: PharmacyOrder | null;
  /** What stockRepo.finalizeReservation returns. Default: a stock-shaped object. */
  finalizeReturns?: unknown;
  /** What stockRepo.releaseReservation returns. */
  releaseReturns?: unknown;
  /** Throw inside the tx body (after lookups). */
  txThrows?: unknown;
  /** Succeeded payment record for refund/chargeback paths. */
  succeededRecord?: PaymentProviderRecord | null;
  /** Latest ledger status returned by lifecycle mock (for idempotency tests). */
  lifecycleStatus?: string;
  /**
   * Make `stockRepo.finalizeReservation` throw. This simulates a
   * mid-tx stock-mutation failure; the service must propagate the
   * throw out of the tx body so the runner rolls back.
   */
  finalizeThrows?: unknown;
}

function makeService(opts: MakeServiceOpts = {}): {
  service: PaymentWebhookService;
  calls: MockCalls;
} {
  const calls: MockCalls = {
    ledgerInsert: [],
    ledgerProcessed: [],
    ledgerFailed: [],
    recordSucceeded: [],
    recordFailed: [],
    recordExpired: [],
    recordLookupBySession: [],
    recordLookupByOrder: [],
    orderFindById: [],
    orderListItems: [],
    orderMarkPaid: [],
    stockFinalize: [],
    stockRelease: [],
    stockDispensed: [],
    stockReleased: [],
    outbox: [],
    tx: { started: 0 },
    audit: [],
    lifecycle: [],
    recordRefunded: [],
    recordSucceededLookup: [],
  };

  const webhookEventRepo = {
    tryInsertReceived: (input: { eventId: string; eventType: string }) => {
      calls.ledgerInsert.push({
        eventId: input.eventId,
        eventType: input.eventType,
      });
      return Promise.resolve(
        opts.ledgerInsertResult ?? {
          inserted: true,
          row: fakeLedgerRow({ eventId: input.eventId, eventType: input.eventType }),
        },
      );
    },
    markProcessed: (eventId: string) => {
      calls.ledgerProcessed.push(eventId);
      return Promise.resolve(fakeLedgerRow({ eventId, status: "processed" }));
    },
    markFailed: (eventId: string, error: string) => {
      calls.ledgerFailed.push({ eventId, error });
      return Promise.resolve(fakeLedgerRow({ eventId, status: "failed", lastError: error }));
    },
    findById: () => Promise.resolve(null),
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[0];

  const paymentRecordRepo = {
    findOpenByProviderRecordId: (provider: string, providerRecordId: string) => {
      calls.recordLookupBySession.push({ provider, providerRecordId });
      return Promise.resolve(
        opts.recordBySession === undefined ? null : opts.recordBySession,
      );
    },
    findOpenForOrder: (orderId: string) => {
      calls.recordLookupByOrder.push(orderId);
      return Promise.resolve(
        opts.recordByOrder === undefined ? null : opts.recordByOrder,
      );
    },
    markSucceeded: (
      id: string,
      options: { paymentIntentId?: string | null },
    ) => {
      calls.recordSucceeded.push({ id, paymentIntentId: options.paymentIntentId });
      return Promise.resolve(fakeRecord({ id, status: "succeeded" }));
    },
    markFailed: (id: string, options: { failureReason?: string | null }) => {
      calls.recordFailed.push({ id, failureReason: options.failureReason });
      return Promise.resolve(fakeRecord({ id, status: "failed" }));
    },
    markExpired: (id: string) => {
      calls.recordExpired.push(id);
      return Promise.resolve(fakeRecord({ id, status: "cancelled" }));
    },
    findSucceededForOrder: (orderId: string) => {
      calls.recordSucceededLookup.push(orderId);
      return Promise.resolve(
        opts.succeededRecord === undefined ? null : opts.succeededRecord,
      );
    },
    findByPaymentIntentId: () => Promise.resolve(null),
    markRefunded: (
      id: string,
      options: { refundId?: string | null },
    ) => {
      calls.recordRefunded.push({ id, refundId: options.refundId });
      return Promise.resolve(fakeRecord({ id, status: "refunded" }));
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[1];

  const orderRepo = {
    findById: (id: string) => {
      calls.orderFindById.push(id);
      return Promise.resolve(opts.order === undefined ? null : opts.order);
    },
    listItems: (id: string) => {
      calls.orderListItems.push(id);
      return Promise.resolve(opts.items ?? []);
    },
    markPaid: (orderId: string, lock: { paymentRecordId: string }) => {
      calls.orderMarkPaid.push({ orderId, paymentRecordId: lock.paymentRecordId });
      if (opts.markPaidReturns === undefined) {
        return Promise.resolve(fakeOrder({ status: "paid", paidAt: "2026-05-14T01:01:00.000Z" }));
      }
      return Promise.resolve(opts.markPaidReturns);
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[2];

  const stockRepo = {
    finalizeReservation: (
      stockItemId: string,
      _pharmacyTenantId: string,
      quantity: number,
    ) => {
      calls.stockFinalize.push({ stockItemId, quantity });
      if (opts.finalizeThrows !== undefined) {
        return Promise.reject(opts.finalizeThrows);
      }
      if (opts.finalizeReturns === undefined) {
        return Promise.resolve({ id: stockItemId } as unknown);
      }
      return Promise.resolve(opts.finalizeReturns);
    },
    releaseReservation: (
      stockItemId: string,
      _pharmacyTenantId: string,
      quantity: number,
    ) => {
      calls.stockRelease.push({ stockItemId, quantity });
      if (opts.releaseReturns === undefined) {
        return Promise.resolve({ id: stockItemId } as unknown);
      }
      return Promise.resolve(opts.releaseReturns);
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[3];

  const stockMovementRepo = {
    recordDispensed: (input: {
      stockItemId: string;
      quantity: number;
      paymentRecordId: string;
      metadata?: Record<string, unknown>;
    }) => {
      calls.stockDispensed.push({
        stockItemId: input.stockItemId,
        quantity: input.quantity,
        paymentRecordId: input.paymentRecordId,
        metadata: input.metadata,
      });
      return Promise.resolve();
    },
    recordReleased: (input: {
      stockItemId: string;
      quantity: number;
      reason: string;
    }) => {
      calls.stockReleased.push({
        stockItemId: input.stockItemId,
        quantity: input.quantity,
        reason: input.reason,
      });
      return Promise.resolve();
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[4];

  const outbox = {
    appendEvent: (event: { eventType: string; payload: Record<string, unknown> }) => {
      calls.outbox.push({ eventType: event.eventType, payload: event.payload });
      return Promise.resolve({} as unknown);
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[5];

  const txRunner = (async <T>(
    fn: (r: QueryRunner) => Promise<T>,
  ): Promise<T> => {
    calls.tx.started++;
    if (opts.txThrows) {
      // Run fn first so calls populate, then throw — mimics handler
      // running to a certain point then blowing up.
      try {
        await fn({} as QueryRunner);
      } catch {
        /* swallow inner; outer throw is the canonical one */
      }
      throw opts.txThrows;
    }
    return fn({} as QueryRunner);
  }) as ConstructorParameters<typeof PaymentWebhookService>[6];

  const auditLog = ((entry: Record<string, unknown>) => {
    calls.audit.push(entry);
  }) as ConstructorParameters<typeof PaymentWebhookService>[7];

  let lifecycleStatus = opts.lifecycleStatus ?? "checkout_pending";
  const reimbursementLifecycle = {
    markCheckoutPaid: (orderId: string, refs: Record<string, unknown>) => {
      if (lifecycleStatus === "payment_paid") {
        return Promise.resolve({ applied: false, ledger: null, previousStatus: "payment_paid" });
      }
      calls.lifecycle.push({ method: "markCheckoutPaid", orderId, args: refs });
      lifecycleStatus = "payment_paid";
      return Promise.resolve({ applied: true, ledger: null, previousStatus: "checkout_pending" });
    },
    markCheckoutExpired: (orderId: string, refs: Record<string, unknown>) => {
      if (lifecycleStatus === "payment_expired") {
        return Promise.resolve({ applied: false, ledger: null, previousStatus: "payment_expired" });
      }
      calls.lifecycle.push({ method: "markCheckoutExpired", orderId, args: refs });
      lifecycleStatus = "payment_expired";
      return Promise.resolve({ applied: true, ledger: null, previousStatus: "checkout_pending" });
    },
    markPaymentFailed: (orderId: string, refs: Record<string, unknown>) => {
      if (lifecycleStatus === "payment_failed") {
        return Promise.resolve({ applied: false, ledger: null, previousStatus: "payment_failed" });
      }
      calls.lifecycle.push({ method: "markPaymentFailed", orderId, args: refs });
      lifecycleStatus = "payment_failed";
      return Promise.resolve({ applied: true, ledger: null, previousStatus: "checkout_pending" });
    },
    markRefunded: (orderId: string, refs: Record<string, unknown>) => {
      calls.lifecycle.push({ method: "markRefunded", orderId, args: refs });
      lifecycleStatus = "payment_refunded";
      return Promise.resolve({ applied: true, ledger: null, previousStatus: "payment_paid" });
    },
    markChargebackOpen: (orderId: string, refs: Record<string, unknown>) => {
      calls.lifecycle.push({ method: "markChargebackOpen", orderId, args: refs });
      lifecycleStatus = "chargeback_open";
      return Promise.resolve({ applied: true, ledger: null, previousStatus: "payment_paid" });
    },
  } as unknown as ConstructorParameters<typeof PaymentWebhookService>[8];

  const service = new PaymentWebhookService(
    webhookEventRepo,
    paymentRecordRepo,
    orderRepo,
    stockRepo,
    stockMovementRepo,
    outbox,
    txRunner,
    auditLog,
    reimbursementLifecycle,
  );

  return { service, calls };
}

// ---------------------------------------------------------------------------
// Input factories — fabricated Stripe events
// ---------------------------------------------------------------------------

function checkoutCompletedEvent(
  overrides: {
    eventId?: string;
    sessionId?: string;
    orderId?: string | null;
    paymentIntentId?: string | null;
  } = {},
): PaymentWebhookInput {
  const sessionId = overrides.sessionId ?? "cs_test_999";
  const orderIdEntry = overrides.orderId === null
    ? {}
    : { order_id: overrides.orderId ?? ORDER_ID };
  return {
    eventId: overrides.eventId ?? EVT,
    eventType: "checkout.session.completed",
    rawEvent: {
      id: overrides.eventId ?? EVT,
      type: "checkout.session.completed",
    },
    object: {
      id: sessionId,
      payment_intent: overrides.paymentIntentId ?? "pi_test_888",
      metadata: orderIdEntry,
    },
  };
}

function paymentIntentSucceededEvent(
  overrides: { orderId?: string; paymentIntentId?: string } = {},
): PaymentWebhookInput {
  return {
    eventId: EVT,
    eventType: "payment_intent.succeeded",
    rawEvent: {
      id: EVT,
      type: "payment_intent.succeeded",
    },
    object: {
      id: overrides.paymentIntentId ?? "pi_test_888",
      metadata: { order_id: overrides.orderId ?? ORDER_ID },
    },
  };
}

function checkoutExpiredEvent(): PaymentWebhookInput {
  return {
    eventId: EVT,
    eventType: "checkout.session.expired",
    rawEvent: { id: EVT, type: "checkout.session.expired" },
    object: {
      id: "cs_test_999",
      metadata: { order_id: ORDER_ID },
    },
  };
}

function paymentFailedEvent(
  overrides: { failureCode?: string } = {},
): PaymentWebhookInput {
  return {
    eventId: EVT,
    eventType: "payment_intent.payment_failed",
    rawEvent: { id: EVT, type: "payment_intent.payment_failed" },
    object: {
      id: "pi_test_888",
      metadata: { order_id: ORDER_ID },
      last_payment_error: { code: overrides.failureCode ?? "card_declined" },
    },
  };
}

// ===========================================================================
// Idempotency
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent — duplicate delivery (ledger insert returns inserted=false) -> { duplicate }, no domain side effects",
  async fn() {
    const { service, calls } = makeService({
      ledgerInsertResult: {
        inserted: false,
        row: fakeLedgerRow({ status: "processed" }),
      },
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(outcome, { outcome: "duplicate", eventId: EVT });
    assertStrictEquals(calls.ledgerInsert.length, 1);
    assertStrictEquals(calls.ledgerProcessed.length, 0);
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.orderFindById.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
  },
});

// ===========================================================================
// Ignored events
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent — unhandled event type (e.g. invoice.created) -> { ignored }, ledger marked processed, no domain side effects",
  async fn() {
    const { service, calls } = makeService();
    const outcome = await service.handleEvent({
      eventId: EVT,
      eventType: "invoice.created",
      rawEvent: { id: EVT, type: "invoice.created" },
      object: {},
    });
    assertEquals(outcome, {
      outcome: "ignored",
      eventType: "invoice.created",
      reason: "not_handled_in_pr_6b",
    });
    assertStrictEquals(calls.ledgerProcessed.length, 1);
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.outbox.length, 0);
  },
});

// ===========================================================================
// PAID — checkout.session.completed
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent (checkout.session.completed) — happy path: succeeded record + paid order + finalized stock + order.paid outbox",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder({ status: "awaiting_payment" }),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
    });

    const outcome = await service.handleEvent(checkoutCompletedEvent());

    assertEquals(outcome, {
      outcome: "processed",
      orderId: ORDER_ID,
      transition: "marked_paid",
    });

    // Lookup by session id, NOT by order id.
    assertEquals(calls.recordLookupBySession, [
      { provider: "stripe", providerRecordId: "cs_test_999" },
    ]);
    assertStrictEquals(calls.recordLookupByOrder.length, 0);

    // Payment record flipped + pi_xxx recorded.
    assertEquals(calls.recordSucceeded, [
      { id: RECORD_ID, paymentIntentId: "pi_test_888" },
    ]);

    // Order flipped.
    assertEquals(calls.orderMarkPaid, [
      { orderId: ORDER_ID, paymentRecordId: RECORD_ID },
    ]);

    // Stock finalized.
    assertEquals(calls.stockFinalize, [
      { stockItemId: STOCK_A, quantity: 30 },
    ]);
    assertEquals(calls.stockDispensed, [
      {
        stockItemId: STOCK_A,
        quantity: 30,
        paymentRecordId: RECORD_ID,
        metadata: undefined,
      },
    ]);

    // Outbox emitted with the right payload shape.
    assertStrictEquals(calls.outbox.length, 1);
    assertStrictEquals(calls.outbox[0].eventType, "order.paid");
    const payload = calls.outbox[0].payload;
    assertStrictEquals(payload.orderId, ORDER_ID);
    assertStrictEquals(payload.paymentRecordId, RECORD_ID);
    assertStrictEquals(payload.paymentIntentId, "pi_test_888");
    assertStrictEquals(payload.providerSessionId, "cs_test_999");
    assert(Array.isArray(payload.lineItems));
    assertStrictEquals((payload.lineItems as unknown[]).length, 1);

    // Ledger ends at processed.
    assertEquals(calls.ledgerProcessed, [EVT]);
    assertStrictEquals(calls.ledgerFailed.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (checkout.session.completed) — order status NOT awaiting_payment -> no-op, no tx, no outbox",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      // Already paid by a prior delivery.
      order: fakeOrder({ status: "paid" }),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(outcome, {
      outcome: "processed",
      orderId: ORDER_ID,
      transition: "no_op",
    });
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.orderMarkPaid.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
    // Ledger still marked processed so Stripe doesn't retry.
    assertEquals(calls.ledgerProcessed, [EVT]);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (checkout.session.completed) — open record not found (already settled) -> no-op",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: null,
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(outcome.outcome, "processed");
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.outbox.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (checkout.session.completed) — no order_id in metadata -> no-op, ledger still processed",
  async fn() {
    const { service, calls } = makeService();
    const outcome = await service.handleEvent(
      checkoutCompletedEvent({ orderId: null }),
    );
    assertEquals(outcome, {
      outcome: "processed",
      orderId: null,
      transition: "no_op",
    });
    assertStrictEquals(calls.orderFindById.length, 0);
    assertStrictEquals(calls.tx.started, 0);
    assertEquals(calls.ledgerProcessed, [EVT]);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (paid path) — lines with stockItemId=null or quantity=0 are SKIPPED for finalize",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [
        fakeOrderItem({ id: ORDER_ITEM_A, stockItemId: STOCK_A, quantity: 30 }),
        // Deferred line: no SKU.
        fakeOrderItem({ id: ORDER_ITEM_B, stockItemId: null, quantity: 10 }),
        // Zero-qty line.
        fakeOrderItem({
          id: "skip-zero",
          stockItemId: STOCK_B,
          quantity: 0,
        }),
      ],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals((outcome as { transition: string }).transition, "marked_paid");
    // Only ONE finalize call — for the priced/sku'd line.
    assertEquals(calls.stockFinalize, [
      { stockItemId: STOCK_A, quantity: 30 },
    ]);
    assertEquals(calls.stockDispensed.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (paid path) — finalizeReservation returns null -> still records audit row with warning metadata",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
      finalizeReturns: null,
    });
    await service.handleEvent(checkoutCompletedEvent());
    assertEquals(calls.stockDispensed, [
      {
        stockItemId: STOCK_A,
        quantity: 30,
        paymentRecordId: RECORD_ID,
        metadata: { warning: "finalize_returned_null" },
      },
    ]);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (paid path) — order.markPaid returns null (race) -> no outbox, transition=no_op",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder({ status: "awaiting_payment" }),
      items: [fakeOrderItem()],
      markPaidReturns: null,
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.outbox.length, 0);
  },
});

// ===========================================================================
// PAID — payment_intent.succeeded (lookup by orderId)
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent (payment_intent.succeeded) — looks up record by orderId, NOT by session id",
  async fn() {
    const { service, calls } = makeService({
      recordByOrder: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(paymentIntentSucceededEvent());
    assertEquals((outcome as { transition: string }).transition, "marked_paid");
    assertStrictEquals(calls.recordLookupBySession.length, 0);
    assertEquals(calls.recordLookupByOrder, [ORDER_ID]);
    // paymentIntentId derived from object.id directly.
    assertEquals(calls.recordSucceeded, [
      { id: RECORD_ID, paymentIntentId: "pi_test_888" },
    ]);
    // Outbox carries the PI id but providerSessionId=null.
    assertStrictEquals(calls.outbox[0].payload.providerSessionId, null);
    assertStrictEquals(calls.outbox[0].payload.paymentIntentId, "pi_test_888");
  },
});

// ===========================================================================
// FAILED — payment_intent.payment_failed
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent (payment_intent.payment_failed) — record marked failed with code, stock released, order.payment_failed outbox",
  async fn() {
    const { service, calls } = makeService({
      recordByOrder: fakeRecord(),
      order: fakeOrder({ status: "awaiting_payment" }),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
    });

    const outcome = await service.handleEvent(paymentFailedEvent());
    assertEquals(outcome, {
      outcome: "processed",
      orderId: ORDER_ID,
      transition: "marked_payment_failed",
    });

    assertEquals(calls.recordFailed, [
      { id: RECORD_ID, failureReason: "card_declined" },
    ]);
    // Order stays awaiting_payment — markPaid never called.
    assertStrictEquals(calls.orderMarkPaid.length, 0);

    assertEquals(calls.stockRelease, [
      { stockItemId: STOCK_A, quantity: 30 },
    ]);
    assertEquals(calls.stockReleased, [
      { stockItemId: STOCK_A, quantity: 30, reason: "payment_failed" },
    ]);

    assertStrictEquals(calls.outbox[0].eventType, "order.payment_failed");
    const payload = calls.outbox[0].payload;
    assertStrictEquals(payload.reason, "payment_failed");
    assertStrictEquals(payload.failureReason, "card_declined");
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (payment_intent.payment_failed) — releaseReservation returns null -> NO stock_movements row for that line",
  async fn() {
    const { service, calls } = makeService({
      recordByOrder: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
      releaseReturns: null,
    });
    await service.handleEvent(paymentFailedEvent());
    // Release was attempted...
    assertEquals(calls.stockRelease.length, 1);
    // ...but no ledger row was written because the guard said
    // "no actual stock came back" — writing a +30 row anyway
    // would distort cumulative-sum reconciliation.
    assertEquals(calls.stockReleased.length, 0);
  },
});

// ===========================================================================
// EXPIRED — checkout.session.expired
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent (checkout.session.expired) — record marked expired (cancelled), stock released with reason=checkout_expired",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
    });

    const outcome = await service.handleEvent(checkoutExpiredEvent());
    assertEquals((outcome as { transition: string }).transition, "marked_payment_failed");

    // markExpired (not markFailed) is used.
    assertEquals(calls.recordExpired, [RECORD_ID]);
    assertStrictEquals(calls.recordFailed.length, 0);

    assertEquals(calls.stockReleased, [
      { stockItemId: STOCK_A, quantity: 30, reason: "checkout_expired" },
    ]);

    const payload = calls.outbox[0].payload;
    assertStrictEquals(payload.reason, "checkout_expired");
    assertStrictEquals(payload.failureReason, null);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent (failure path) — order already moved out of awaiting_payment -> no-op (cannot revert paid order's reservation)",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder({ status: "paid" }),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutExpiredEvent());
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.recordExpired.length, 0);
    assertStrictEquals(calls.stockRelease.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
  },
});

// ===========================================================================
// Error path — handler throws
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent — tx body throws -> outcome=failed, ledger marked failed with error message, error never propagates",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
      txThrows: new Error("simulated DB failure"),
    });

    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(outcome.outcome, "failed");
    assertStrictEquals(
      (outcome as { error: string }).error,
      "simulated DB failure",
    );
    assertStrictEquals(calls.ledgerFailed.length, 1);
    assertStrictEquals(calls.ledgerFailed[0].error, "simulated DB failure");
    assertStrictEquals(calls.ledgerProcessed.length, 0);
  },
});

// ===========================================================================
// HARDENING — wrong provider / wrong order guards (PR 6b follow-up)
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "HARDENING — open record provider mismatch (e.g. 'paypal' record) -> no-op, no domain side effects",
  async fn() {
    const { service, calls } = makeService({
      // Open record points at a non-stripe provider. In reality
      // findOpenByProviderRecordId filters by provider='stripe',
      // but we test the in-service guard against a future repo
      // signature change.
      recordBySession: fakeRecord({
        provider: "paypal" as unknown as PaymentProviderRecord["provider"],
      }),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.recordSucceeded.length, 0);
    assertStrictEquals(calls.orderMarkPaid.length, 0);
    assertStrictEquals(calls.stockFinalize.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
    assertStrictEquals(calls.audit.length, 0);
    assertStrictEquals(calls.ledgerProcessed.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "HARDENING — order-id mismatch between metadata.order_id and open record.orderId -> no-op, no domain side effects",
  async fn() {
    const { service, calls } = makeService({
      // metadata says ORDER_ID (the constant), but the open
      // record points to a different order. A buggy router or
      // a forged event with mismatched ids must NOT mark the
      // metadata-side order paid.
      recordBySession: fakeRecord({ orderId: "different-order-99999" }),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.recordSucceeded.length, 0);
    assertStrictEquals(calls.orderMarkPaid.length, 0);
    assertStrictEquals(calls.stockFinalize.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
    assertStrictEquals(calls.audit.length, 0);
    assertStrictEquals(calls.ledgerProcessed.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "HARDENING — order-id mismatch on FAILURE path -> no-op, no release, no outbox",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord({ orderId: "different-order-99999" }),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(paymentFailedEvent());
    assertEquals((outcome as { transition: string }).transition, "no_op");
    assertStrictEquals(calls.tx.started, 0);
    assertStrictEquals(calls.recordFailed.length, 0);
    assertStrictEquals(calls.recordExpired.length, 0);
    assertStrictEquals(calls.stockRelease.length, 0);
    assertStrictEquals(calls.outbox.length, 0);
    assertStrictEquals(calls.audit.length, 0);
  },
});

// ===========================================================================
// HARDENING — stock finalization rollback (PR 6b follow-up)
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "HARDENING — finalizeReservation THROWS inside tx -> entire transaction rolls back, NO order.paid outbox row, NO audit log, outcome=failed, ledger marked failed",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A, quantity: 30 })],
      finalizeThrows: new Error("stock_finalize_failed"),
    });

    const outcome = await service.handleEvent(checkoutCompletedEvent());

    // The route would map this to HTTP 200 (outcome=failed). The
    // service signalled failure via the outcome shape, not a throw,
    // so the route layer sees a structured failure (NOT a
    // programmer error 500).
    assertEquals(outcome.outcome, "failed");
    assertStrictEquals(
      (outcome as { error: string }).error,
      "stock_finalize_failed",
    );

    // Tx ran exactly once.
    assertStrictEquals(calls.tx.started, 1);

    // Record markSucceeded + orderMarkPaid DID run (they're earlier
    // in the tx body) — but because the tx threw, the txRunner
    // rolls them back. The mocks record the CALL, but the durable
    // state is unaffected because a real txRunner rolls back the
    // underlying connection.
    //
    // What we MUST assert here is the contract the test can verify:
    //   - The outbox `appendEvent` was NEVER called (it's after
    //     finalize, so the throw aborts the tx before reaching it).
    //   - The audit log was NEVER called (it's after the tx).
    //   - The ledger was marked FAILED, not processed.
    assertStrictEquals(calls.outbox.length, 0);
    assertStrictEquals(calls.audit.length, 0);
    assertStrictEquals(calls.ledgerFailed.length, 1);
    assertStrictEquals(calls.ledgerProcessed.length, 0);
    assertStrictEquals(
      calls.ledgerFailed[0].error,
      "stock_finalize_failed",
    );
  },
});

// ===========================================================================
// HARDENING — structured audit logs at terminal transitions (PR 6b follow-up)
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "HARDENING — paid transition emits a structured audit log entry with full forensics",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(outcome.outcome, "processed");
    assertStrictEquals(calls.audit.length, 1);
    const entry = calls.audit[0];
    assertStrictEquals(entry.transition, "paid");
    assertStrictEquals(entry.orderId, ORDER_ID);
    assertStrictEquals(entry.paymentRecordId, RECORD_ID);
    assertStrictEquals(entry.pharmacyTenantId, PHARMACY_TENANT);
    assertStrictEquals(entry.patientId, PATIENT_ID);
    assertStrictEquals(entry.provider, "stripe");
    assertStrictEquals(entry.providerSessionId, "cs_test_999");
    assertStrictEquals(entry.paymentIntentId, "pi_test_888");
    assertStrictEquals(entry.amount, 75);
    assertStrictEquals(entry.currencyCode, "EUR");
    assertStrictEquals(entry.failureReason, null);
    assertStrictEquals(entry.sourceEventId, EVT);
    assertStrictEquals(entry.sourceEventType, "checkout.session.completed");
    assert(typeof entry.occurredAt === "string" && entry.occurredAt.length > 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "HARDENING — payment_failed transition emits audit log with failure reason",
  async fn() {
    const { service, calls } = makeService({
      // payment_intent.payment_failed has no checkout-session id,
      // so the service looks up by orderId.
      recordByOrder: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(
      paymentFailedEvent({ failureCode: "insufficient_funds" }),
    );
    assertEquals(outcome.outcome, "processed");
    assertStrictEquals(calls.audit.length, 1);
    const entry = calls.audit[0];
    assertStrictEquals(entry.transition, "payment_failed");
    assertStrictEquals(entry.orderId, ORDER_ID);
    assertStrictEquals(entry.failureReason, "insufficient_funds");
    assertStrictEquals(entry.sourceEventType, "payment_intent.payment_failed");
  },
});

Deno.test({
  ...testOpts,
  name:
    "HARDENING — checkout_expired transition emits audit log with failureReason='expired'",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });
    const outcome = await service.handleEvent(checkoutExpiredEvent());
    assertEquals(outcome.outcome, "processed");
    assertStrictEquals(calls.audit.length, 1);
    const entry = calls.audit[0];
    assertStrictEquals(entry.transition, "checkout_expired");
    assertStrictEquals(entry.failureReason, "expired");
    assertStrictEquals(entry.sourceEventType, "checkout.session.expired");
  },
});

Deno.test({
  ...testOpts,
  name:
    "HARDENING — no-op paths (record-not-found, order-not-found, status guard) DO NOT emit audit log",
  async fn() {
    // Case A: open record not found.
    {
      const { service, calls } = makeService({
        recordBySession: null,
        order: fakeOrder(),
        items: [fakeOrderItem()],
      });
      await service.handleEvent(checkoutCompletedEvent());
      assertStrictEquals(calls.audit.length, 0);
    }
    // Case B: order already paid (status guard).
    {
      const { service, calls } = makeService({
        recordBySession: fakeRecord(),
        order: fakeOrder({ status: "paid" }),
        items: [fakeOrderItem()],
      });
      await service.handleEvent(checkoutCompletedEvent());
      assertStrictEquals(calls.audit.length, 0);
    }
    // Case C: markPaid race (returns null inside tx).
    {
      const { service, calls } = makeService({
        recordBySession: fakeRecord(),
        order: fakeOrder(),
        items: [fakeOrderItem()],
        markPaidReturns: null,
      });
      await service.handleEvent(checkoutCompletedEvent());
      assertStrictEquals(calls.audit.length, 0);
    }
  },
});

// ===========================================================================
// PR 6 — reimbursement ledger lifecycle wiring
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handleEvent — checkout.session.completed updates ledger to payment_paid idempotently",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem()],
    });

    const first = await service.handleEvent(checkoutCompletedEvent());
    assertEquals(first.outcome, "processed");
    assertStrictEquals(
      calls.lifecycle.filter((c) => c.method === "markCheckoutPaid").length,
      1,
    );

    const { service: service2, calls: calls2 } = makeService({
      ledgerInsertResult: { inserted: false, row: fakeLedgerRow({ status: "processed" }) },
    });
    const duplicate = await service2.handleEvent(checkoutCompletedEvent({ eventId: "evt_dup" }));
    assertEquals(duplicate.outcome, "duplicate");
    assertStrictEquals(calls2.lifecycle.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent — checkout.session.expired updates ledger to payment_expired without double-update",
  async fn() {
    const { service, calls } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A })],
      lifecycleStatus: "checkout_pending",
    });

    await service.handleEvent(checkoutExpiredEvent());
    assertStrictEquals(
      calls.lifecycle.filter((c) => c.method === "markCheckoutExpired").length,
      1,
    );

    const { service: service2, calls: calls2 } = makeService({
      recordBySession: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A })],
      lifecycleStatus: "payment_expired",
    });
    await service2.handleEvent(checkoutExpiredEvent());
    assertStrictEquals(
      calls2.lifecycle.filter((c) => c.method === "markCheckoutExpired").length,
      0,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent — payment_intent.payment_failed updates ledger to payment_failed",
  async fn() {
    const { service, calls } = makeService({
      recordByOrder: fakeRecord(),
      order: fakeOrder(),
      items: [fakeOrderItem({ stockItemId: STOCK_A })],
    });

    await service.handleEvent(paymentFailedEvent());
    assertStrictEquals(
      calls.lifecycle.filter((c) => c.method === "markPaymentFailed").length,
      1,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent — charge.refunded on paid order records refund lifecycle (no stock release)",
  async fn() {
    const { service, calls } = makeService({
      succeededRecord: fakeRecord({ status: "succeeded" }),
      order: fakeOrder({ status: "paid" }),
    });

    const outcome = await service.handleEvent({
      eventId: EVT,
      eventType: "charge.refunded",
      rawEvent: { id: EVT, type: "charge.refunded" },
      object: {
        id: "ch_test_123",
        payment_intent: "pi_test_888",
        metadata: { order_id: ORDER_ID },
        refunds: { data: [{ id: "re_test_456" }] },
      },
    });

    assertEquals(outcome, {
      outcome: "processed",
      orderId: ORDER_ID,
      transition: "marked_refunded",
    });
    assertStrictEquals(calls.recordRefunded.length, 1);
    assertStrictEquals(
      calls.lifecycle.filter((c) => c.method === "markRefunded").length,
      1,
    );
    assertStrictEquals(calls.stockRelease.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handleEvent — charge.dispute.created updates ledger to chargeback_open",
  async fn() {
    const { service, calls } = makeService({
      succeededRecord: fakeRecord({ status: "succeeded" }),
      order: fakeOrder({ status: "preparing" }),
    });

    const outcome = await service.handleEvent({
      eventId: EVT,
      eventType: "charge.dispute.created",
      rawEvent: { id: EVT, type: "charge.dispute.created" },
      object: {
        id: "dp_test_789",
        charge: "ch_test_123",
        payment_intent: "pi_test_888",
        metadata: { order_id: ORDER_ID },
      },
    });

    assertEquals(outcome, {
      outcome: "processed",
      orderId: ORDER_ID,
      transition: "marked_chargeback",
    });
    assertStrictEquals(
      calls.lifecycle.filter((c) => c.method === "markChargebackOpen").length,
      1,
    );
    assertStrictEquals(calls.stockRelease.length, 0);
  },
});
