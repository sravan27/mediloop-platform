/**
 * PaymentWebhookService — Phase 2 PR 6b (inbound payment lifecycle).
 *
 * Consumes verified Stripe webhook events and applies the matching
 * domain transition on `pharmacy_order` / `payment_provider_records` /
 * `pharmacy_stock_items`. The route layer is responsible for
 * signature verification; by the time a `PaymentWebhookInput`
 * reaches this service it is trusted.
 *
 * Two transitions are implemented in this PR:
 *
 *   1. PAID
 *      Trigger:  `checkout.session.completed`
 *                `payment_intent.succeeded` (defensive — Stripe may
 *                                            fire both)
 *      Effect:   - payment_provider_records: open -> succeeded
 *                - pharmacy_orders:          awaiting_payment -> paid
 *                                            (payment_id linked)
 *                - pharmacy_stock_items:     quantity_reserved -= qty
 *                                            per order line
 *                - stock_movements:          one "sold" row per line
 *                - outbox:                   order.paid
 *                - audit:                    order.paid
 *
 *   2. PAYMENT FAILED
 *      Trigger:  `checkout.session.expired`     (treated as expiry)
 *                `payment_intent.payment_failed` (treated as failure)
 *      Effect:   - payment_provider_records: open -> failed | cancelled
 *                                            (cancelled for expiry —
 *                                            see markExpired rationale)
 *                - pharmacy_orders:          stays awaiting_payment so
 *                                            patient can renew via
 *                                            OrderPaymentService.renewPaymentSession
 *                - pharmacy_stock_items:     quantity_reserved -= qty;
 *                                            quantity_available += qty
 *                - stock_movements:          one "reservation_released" row
 *                - outbox:                   order.payment_failed
 *                - audit:                    order.payment_failed
 *
 * Idempotency
 * -----------
 * Two layers:
 *
 *   - DB-level (strongest): `stripe_webhook_events` has `event_id`
 *     as PRIMARY KEY. `tryInsertReceived` returns `inserted: false`
 *     on duplicate delivery, the service short-circuits with an
 *     `{ outcome: "duplicate" }` outcome — no domain work.
 *
 *   - Domain-level (defensive): every UPDATE used by this service
 *     is guarded (`WHERE status='awaiting_payment'`,
 *     `WHERE status IN open-statuses`, `WHERE quantity_reserved >= qty`).
 *     Even if the ledger were somehow circumvented, the second
 *     execution would no-op at the row level.
 *
 * What this service deliberately does NOT do
 * ------------------------------------------
 *   - FHIR `MedicationDispense` mirror. Deferred to a follow-up PR
 *     (see the user's Choice 3 on PR B). The order.paid outbox
 *     event carries everything a mirror handler will need.
 *   - Stripe API calls. All decisions are made from the verified
 *     event body the route handed us; we never round-trip back to
 *     Stripe in this PR.
 *   - Refunds / chargebacks / ledger lifecycle. PR 6 wires
 *     `payment_reimbursement_ledger` updates via
 *     PaymentReimbursementLifecycleService. Refunds after
 *     fulfillment start route to manual_review_required — no
 *     automatic restock or silent patient re-charge.
 */

import type {
  PaymentWebhookInput,
  PharmacyOrder,
  PharmacyOrderItem,
  WebhookProcessingOutcome,
} from "../types/index.ts";
import { PaymentProviderRecordRepository } from "../repositories/paymentProviderRecordRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import { PharmacyStockRepository } from "../repositories/pharmacyStockRepository.ts";
import { StockMovementRepository } from "../repositories/stockMovementRepository.ts";
import { StripeWebhookEventRepository } from "../repositories/stripeWebhookEventRepository.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import {
  type PaymentReimbursementLifecycleService,
  defaultPaymentReimbursementLifecycleService,
} from "../../payments/services/paymentReimbursementLifecycleService.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";

type WithTransactionFn = typeof withTransaction;

/**
 * Structured audit-log sink for terminal payment transitions.
 *
 * Why this exists alongside the outbox + stripe_webhook_events
 * ledger:
 *
 *   - `stripe_webhook_events` is the verbatim Stripe-side
 *     record (one row per delivery, idempotent on event_id).
 *   - `domain_event_outbox` is the durable domain-level record
 *     (one row per state transition, replayed by the publisher).
 *   - This sink is the live OPERATOR stream: when an on-call
 *     greps logs for `[PaymentWebhook][audit] paid order=X` they
 *     get the same forensics WITHOUT having to open the DB.
 *
 * The default sink writes structured JSON via `console.info`.
 * Tests pass a capturing fake to assert the audit shape without
 * relying on stdout noise.
 *
 * NOTE: we deliberately do not call `logFhirAuditEvent` here —
 * its schema requires `actorUserId` (clinician/patient action),
 * which a webhook genuinely does not have. A future
 * `system_audit_logs` table can replace this sink if/when ops
 * wants a unified queryable audit stream.
 */
export type PaymentWebhookAuditLogger = (entry: {
  transition: "paid" | "payment_failed" | "checkout_expired";
  orderId: string;
  paymentRecordId: string;
  pharmacyTenantId: string;
  patientId: string | null;
  provider: "stripe";
  providerSessionId: string | null;
  paymentIntentId: string | null;
  amount: number | null;
  currencyCode: string | null;
  failureReason: string | null;
  sourceEventId: string;
  sourceEventType: string;
  occurredAt: string;
}) => void;

function defaultAuditLogger(): PaymentWebhookAuditLogger {
  return (entry) => {
    console.info(
      `[PaymentWebhook][audit] ${entry.transition} order=${entry.orderId}`,
      JSON.stringify(entry),
    );
  };
}

/**
 * Stripe event types this service knows how to handle. Anything not
 * in this set is acknowledged with `{ outcome: "ignored" }`. We
 * deliberately do NOT throw on unknown types because Stripe sends
 * many events we don't care about (refunds, disputes, etc.) and we
 * want them ACKed so Stripe stops retrying.
 */
const HANDLED_EVENT_TYPES = new Set<string>([
  "checkout.session.completed",
  "payment_intent.succeeded",
  "checkout.session.expired",
  "payment_intent.payment_failed",
  "payment_intent.canceled",
  "charge.refunded",
  "charge.dispute.created",
]);

/**
 * Group of Stripe event types that mean "patient successfully paid".
 * In practice we only need `checkout.session.completed` — that fires
 * for every completed Checkout. `payment_intent.succeeded` is kept
 * as a defensive fallback for the case where the PI succeeds but
 * the session-completed event was lost in transit.
 */
const PAID_EVENT_TYPES = new Set<string>([
  "checkout.session.completed",
  "payment_intent.succeeded",
]);

const EXPIRED_EVENT_TYPES = new Set<string>([
  "checkout.session.expired",
]);

const FAILED_EVENT_TYPES = new Set<string>([
  "payment_intent.payment_failed",
]);

const CANCELED_EVENT_TYPES = new Set<string>([
  "payment_intent.canceled",
]);

const REFUND_EVENT_TYPES = new Set<string>([
  "charge.refunded",
]);

const DISPUTE_EVENT_TYPES = new Set<string>([
  "charge.dispute.created",
]);

export class PaymentWebhookService {
  constructor(
    private readonly webhookEventRepo: StripeWebhookEventRepository =
      new StripeWebhookEventRepository(),
    private readonly paymentRecordRepo: PaymentProviderRecordRepository =
      new PaymentProviderRecordRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly stockMovementRepo: StockMovementRepository =
      new StockMovementRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: WithTransactionFn = withTransaction,
    private readonly auditLog: PaymentWebhookAuditLogger = defaultAuditLogger(),
    private readonly reimbursementLifecycle: PaymentReimbursementLifecycleService =
      defaultPaymentReimbursementLifecycleService(),
  ) {}

  /**
   * Process a single verified Stripe webhook event.
   *
   * Returns a `WebhookProcessingOutcome` describing what happened.
   * The route maps every outcome to HTTP 200 — even failures —
   * because Stripe interprets non-2xx as "retry me", and any retry
   * after we've recorded the event in the ledger is what we want
   * to avoid. A `{ outcome: "failed" }` outcome is logged at warn
   * level by the route for operator follow-up.
   *
   * Throws ONLY on programmer errors (e.g. event body missing
   * required fields). Callers should `try/catch` and respond 500
   * (which Stripe will retry — usually the right thing for a
   * server bug).
   */
  async handleEvent(input: PaymentWebhookInput): Promise<WebhookProcessingOutcome> {
    // ---------- Idempotency check + ledger insert -----------
    const { inserted, row } = await this.webhookEventRepo.tryInsertReceived({
      eventId: input.eventId,
      eventType: input.eventType,
      rawPayload: input.rawEvent,
    });

    if (!inserted) {
      // Duplicate delivery. Whether the prior attempt succeeded
      // or failed doesn't matter at the HTTP layer — both paths
      // ACK with 200 and let operators inspect the ledger for
      // stuck rows.
      return { outcome: "duplicate", eventId: input.eventId };
    }
    void row; // keep `row` available for future logging hooks

    // ---------- Ignore unhandled event types ----------------
    if (!HANDLED_EVENT_TYPES.has(input.eventType)) {
      await this.webhookEventRepo.markProcessed(input.eventId);
      return {
        outcome: "ignored",
        eventType: input.eventType,
        reason: "not_handled_in_pr_6b",
      };
    }

    // ---------- Dispatch ------------------------------------
    try {
      if (PAID_EVENT_TYPES.has(input.eventType)) {
        const transition = await this.handlePaidEvent(input);
        await this.webhookEventRepo.markProcessed(input.eventId);
        return {
          outcome: "processed",
          orderId: transition.orderId,
          transition: transition.kind,
        };
      }

      if (
        EXPIRED_EVENT_TYPES.has(input.eventType) ||
        FAILED_EVENT_TYPES.has(input.eventType)
      ) {
        const transition = await this.handleFailureOrExpiryEvent(input);
        await this.webhookEventRepo.markProcessed(input.eventId);
        return {
          outcome: "processed",
          orderId: transition.orderId,
          transition: transition.kind,
        };
      }

      if (CANCELED_EVENT_TYPES.has(input.eventType)) {
        const transition = await this.handlePaymentCanceledEvent(input);
        await this.webhookEventRepo.markProcessed(input.eventId);
        return {
          outcome: "processed",
          orderId: transition.orderId,
          transition: transition.kind,
        };
      }

      if (REFUND_EVENT_TYPES.has(input.eventType)) {
        const transition = await this.handleRefundEvent(input);
        await this.webhookEventRepo.markProcessed(input.eventId);
        return {
          outcome: "processed",
          orderId: transition.orderId,
          transition: transition.kind,
        };
      }

      if (DISPUTE_EVENT_TYPES.has(input.eventType)) {
        const transition = await this.handleChargebackEvent(input);
        await this.webhookEventRepo.markProcessed(input.eventId);
        return {
          outcome: "processed",
          orderId: transition.orderId,
          transition: transition.kind,
        };
      }

      // Should be unreachable because of the HANDLED_EVENT_TYPES
      // gate, but TS doesn't narrow the set check. Treat as ignored.
      await this.webhookEventRepo.markProcessed(input.eventId);
      return {
        outcome: "ignored",
        eventType: input.eventType,
        reason: "unreachable",
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Record the failure on the ledger so operators / a future
      // retry worker can find it. Swallow downstream errors so we
      // still return a structured outcome to the route.
      try {
        await this.webhookEventRepo.markFailed(input.eventId, message);
      } catch (ledgerErr) {
        console.error(
          "[PaymentWebhook] failed to update ledger after handler error:",
          ledgerErr,
        );
      }
      return { outcome: "failed", eventId: input.eventId, error: message };
    }
  }

  // =========================================================
  // PAID path
  // =========================================================

  /**
   * Common handler for `checkout.session.completed` and
   * `payment_intent.succeeded`. Both events carry the data we
   * need under `event.data.object`:
   *
   *   - checkout.session.completed
   *       object.id              = cs_xxx (matches our
   *                                provider_record_id)
   *       object.payment_intent  = pi_xxx (record on the PR
   *                                record's metadata for future
   *                                refund flows)
   *       object.metadata.order_id = our internal pharmacy_order.id
   *
   *   - payment_intent.succeeded
   *       object.id              = pi_xxx
   *       object.metadata.order_id = our internal pharmacy_order.id
   *       (no checkout-session-id available; we look up the
   *        payment record by order_id instead)
   */
  private async handlePaidEvent(
    input: PaymentWebhookInput,
  ): Promise<{ orderId: string | null; kind: "marked_paid" | "no_op" }> {
    const orderId = extractOrderId(input);
    if (!orderId) {
      // No order in metadata — this is either a subscription/SaaS
      // event mistakenly routed here, or a programmer error
      // upstream. Either way, ACK and move on; we never want
      // Stripe to retry an event we can't action.
      return { orderId: null, kind: "no_op" };
    }

    // Find the open record — by checkout-session id when present,
    // by order id otherwise. Both are guarded against settled
    // sessions: `findOpenByProviderRecordId` filters on
    // open-statuses, so a re-delivery after the first success
    // returns null here and we treat it as a no-op.
    const sessionId = extractCheckoutSessionId(input);
    const paymentIntentId = extractPaymentIntentId(input);

    const openRecord = sessionId
      ? await this.paymentRecordRepo.findOpenByProviderRecordId(
        "stripe",
        sessionId,
      )
      : await this.paymentRecordRepo.findOpenForOrder(orderId);

    if (!openRecord) {
      return { orderId, kind: "no_op" };
    }

    // -------- Wrong-provider / wrong-order guard --------
    // `findOpenByProviderRecordId` already filters by
    // `provider='stripe'`, so we don't expect the wrong provider
    // here. We assert it defensively in case the repo signature
    // changes underneath us.
    if (openRecord.provider !== "stripe") {
      console.warn(
        "[PaymentWebhook] provider mismatch on open record",
        JSON.stringify({
          eventId: input.eventId,
          eventType: input.eventType,
          openRecordId: openRecord.id,
          openRecordProvider: openRecord.provider,
        }),
      );
      return { orderId, kind: "no_op" };
    }
    // Hard guard against an event whose `metadata.order_id`
    // claims order A while the cs_xxx session points to a record
    // for order B. This SHOULD be impossible because lock-time
    // creates them as a pair, but the cost of checking is one
    // string compare and the cost of not checking is mis-flipping
    // an order to `paid`. No-op + structured warn so on-call
    // sees the anomaly.
    if (openRecord.orderId !== orderId) {
      console.warn(
        "[PaymentWebhook] order-id mismatch between metadata and open record",
        JSON.stringify({
          eventId: input.eventId,
          eventType: input.eventType,
          metadataOrderId: orderId,
          openRecordId: openRecord.id,
          openRecordOrderId: openRecord.orderId,
        }),
      );
      return { orderId, kind: "no_op" };
    }

    // Pre-tx read of order + items so we know what stock to
    // finalize. We do this OUTSIDE the tx to keep it short.
    const [order, items] = await Promise.all([
      this.orderRepo.findById(orderId),
      this.orderRepo.listItems(orderId),
    ]);

    if (!order) {
      // Race: record exists but order vanished. Bail with a
      // no-op; an operator can investigate via the ledger.
      return { orderId, kind: "no_op" };
    }

    if (order.status !== "awaiting_payment") {
      // Already paid (or cancelled). Idempotent no-op.
      return { orderId, kind: "no_op" };
    }

    const result = await this.txRunner(async (runner: QueryRunner) => {
      // (1) Flip the payment record. Guarded; null means already
      //     terminal -> we still try to mark the order paid below
      //     (the record might have been finalised in a prior
      //     interrupted attempt).
      await this.paymentRecordRepo.markSucceeded(
        openRecord.id,
        { paymentIntentId: paymentIntentId ?? null },
        runner,
      );

      // (2) Flip the order. Guarded WHERE status='awaiting_payment'
      //     — null here means another concurrent webhook beat us
      //     to it; bail with a no-op.
      const lockedOrder = await this.orderRepo.markPaid(
        orderId,
        { paymentRecordId: openRecord.id },
        runner,
      );
      if (!lockedOrder) {
        return { kind: "no_op" as const };
      }

      // (3) Finalise stock for each line that holds a SKU and a
      //     quantity. Some lines may carry stockItemId=null
      //     (deferred, unavailable, generic-without-batch). We
      //     skip those — they never consumed inventory in the
      //     first place.
      for (const item of items) {
        if (!item.stockItemId || !(item.quantity > 0)) continue;

        const finalised = await this.stockRepo.finalizeReservation(
          item.stockItemId,
          order.pharmacyTenantId,
          item.quantity,
          runner,
        );
        if (!finalised) {
          // Guard failed: someone already finalised this row, or
          // the reserved counter is short. Continue to record the
          // audit-only stock_movement row but flag the metadata so
          // a reconciliation tool can spot the anomaly.
          await this.stockMovementRepo.recordDispensed(
            {
              pharmacyTenantId: order.pharmacyTenantId,
              stockItemId: item.stockItemId,
              quantity: item.quantity,
              orderId: order.id,
              paymentRecordId: openRecord.id,
              metadata: { warning: "finalize_returned_null" },
            },
            runner,
          );
          continue;
        }

        await this.stockMovementRepo.recordDispensed(
          {
            pharmacyTenantId: order.pharmacyTenantId,
            stockItemId: item.stockItemId,
            quantity: item.quantity,
            orderId: order.id,
            paymentRecordId: openRecord.id,
          },
          runner,
        );
      }

      // (4) Outbox + audit. Both fail-fast inside the tx so a
      //     handler bug rolls back EVERYTHING — we never end up
      //     in "order paid but no event emitted".
      // (4) Outbox event. We deliberately skip the FHIR audit log
      //     here: that table requires a real `actorUserId` (its
      //     schema models clinician/patient actions, not
      //     system-driven webhooks). The outbox row with
      //     `sourceEventId` + `sourceEventType` in metadata + the
      //     stripe_webhook_events ledger row together give us full
      //     forensics: "this order was paid because of Stripe event
      //     X at time Y". A future PR can introduce a dedicated
      //     `system_audit_logs` table if a single unified audit
      //     stream is needed.
      await this.outbox.appendEvent(
        {
          eventType: "order.paid",
          aggregateType: "pharmacy_order",
          aggregateId: order.id,
          tenantId: order.pharmacyTenantId,
          payload: {
            orderId: order.id,
            prescriptionId: order.prescriptionId,
            patientId: order.patientId,
            pharmacyTenantId: order.pharmacyTenantId,
            paymentRecordId: openRecord.id,
            totalAmount: order.totalAmount,
            patientDueAmount: order.patientDueAmount,
            currencyCode: order.currencyCode,
            paidAt: new Date().toISOString(),
            provider: "stripe",
            providerSessionId: sessionId ?? null,
            paymentIntentId: paymentIntentId ?? null,
            lineItems: buildLineItemSummary(items),
          },
          metadata: {
            sourceEventId: input.eventId,
            sourceEventType: input.eventType,
          },
        },
        runner,
      );

      await this.reimbursementLifecycle.markCheckoutPaid(
        orderId,
        {
          stripePaymentIntentId: paymentIntentId ?? null,
          stripeCheckoutSessionId: sessionId ?? null,
          sourceEventId: input.eventId,
          sourceEventType: input.eventType,
        },
        runner,
      );

      return { kind: "marked_paid" as const };
    });

    // Structured audit log outside the tx so a logger crash never
    // rolls back a successful transition. Only fires on the
    // happy path — the guarded no_op return above never logs.
    if (result.kind === "marked_paid") {
      this.auditLog({
        transition: "paid",
        orderId: order.id,
        paymentRecordId: openRecord.id,
        pharmacyTenantId: order.pharmacyTenantId,
        patientId: order.patientId,
        provider: "stripe",
        providerSessionId: sessionId ?? null,
        paymentIntentId: paymentIntentId ?? null,
        amount: order.totalAmount ?? null,
        currencyCode: order.currencyCode ?? null,
        failureReason: null,
        sourceEventId: input.eventId,
        sourceEventType: input.eventType,
        occurredAt: new Date().toISOString(),
      });
    }

    return { orderId, kind: result.kind };
  }

  // =========================================================
  // FAILED / EXPIRED path
  // =========================================================

  private async handleFailureOrExpiryEvent(
    input: PaymentWebhookInput,
  ): Promise<{ orderId: string | null; kind: "marked_payment_failed" | "no_op" }> {
    const orderId = extractOrderId(input);
    if (!orderId) {
      return { orderId: null, kind: "no_op" };
    }

    const sessionId = extractCheckoutSessionId(input);
    const failureReason = extractFailureReason(input);
    const isExpiry = EXPIRED_EVENT_TYPES.has(input.eventType);

    const openRecord = sessionId
      ? await this.paymentRecordRepo.findOpenByProviderRecordId(
        "stripe",
        sessionId,
      )
      : await this.paymentRecordRepo.findOpenForOrder(orderId);

    if (!openRecord) {
      return { orderId, kind: "no_op" };
    }

    // Same wrong-provider / wrong-order guard as the paid path.
    // Mis-routing a failure event is less catastrophic than
    // mis-routing a success (we'd "release" stock the patient
    // does still own), but it's still wrong; refuse to act.
    if (openRecord.provider !== "stripe") {
      console.warn(
        "[PaymentWebhook] provider mismatch on open record (failure path)",
        JSON.stringify({
          eventId: input.eventId,
          eventType: input.eventType,
          openRecordId: openRecord.id,
          openRecordProvider: openRecord.provider,
        }),
      );
      return { orderId, kind: "no_op" };
    }
    if (openRecord.orderId !== orderId) {
      console.warn(
        "[PaymentWebhook] order-id mismatch between metadata and open record (failure path)",
        JSON.stringify({
          eventId: input.eventId,
          eventType: input.eventType,
          metadataOrderId: orderId,
          openRecordId: openRecord.id,
          openRecordOrderId: openRecord.orderId,
        }),
      );
      return { orderId, kind: "no_op" };
    }

    const [order, items] = await Promise.all([
      this.orderRepo.findById(orderId),
      this.orderRepo.listItems(orderId),
    ]);

    if (!order || order.status !== "awaiting_payment") {
      // Order has already moved on; release the stock anyway
      // is NOT safe (we'd be reverting a paid order's reservation).
      // Just no-op.
      return { orderId, kind: "no_op" };
    }

    const result = await this.txRunner(async (runner: QueryRunner) => {
      // (1) Flip the payment record. Expired -> cancelled with
      //     metadata.failureReason='expired'; failed -> failed
      //     with the parsed reason.
      if (isExpiry) {
        await this.paymentRecordRepo.markExpired(openRecord.id, runner);
      } else {
        await this.paymentRecordRepo.markFailed(
          openRecord.id,
          { failureReason: failureReason ?? null },
          runner,
        );
      }

      // (2) Order stays in awaiting_payment so the patient can
      //     renew. We do NOT call orderRepo here.

      // (3) Release each reserved line back to available.
      for (const item of items) {
        if (!item.stockItemId || !(item.quantity > 0)) continue;

        const released = await this.stockRepo.releaseReservation(
          item.stockItemId,
          order.pharmacyTenantId,
          item.quantity,
          runner,
        );
        if (!released) {
          // Already released by a prior delivery or never reserved.
          // Skip the ledger row — recording a release with no
          // actual stock change would distort cumulative-sum
          // reconciliation.
          continue;
        }
        await this.stockMovementRepo.recordReleased(
          {
            pharmacyTenantId: order.pharmacyTenantId,
            stockItemId: item.stockItemId,
            quantity: item.quantity,
            orderId: order.id,
            reason: isExpiry ? "checkout_expired" : "payment_failed",
          },
          runner,
        );
      }

      // (4) Outbox + audit.
      // (4) Outbox event. Same reasoning as the paid path: skip the
      //     FHIR audit table (no user actor for system events); rely
      //     on the outbox + stripe_webhook_events ledger pair.
      await this.outbox.appendEvent(
        {
          eventType: "order.payment_failed",
          aggregateType: "pharmacy_order",
          aggregateId: order.id,
          tenantId: order.pharmacyTenantId,
          payload: {
            orderId: order.id,
            prescriptionId: order.prescriptionId,
            patientId: order.patientId,
            pharmacyTenantId: order.pharmacyTenantId,
            paymentRecordId: openRecord.id,
            reason: isExpiry ? "checkout_expired" : "payment_failed",
            failureReason: failureReason ?? null,
            currencyCode: order.currencyCode,
            failedAt: new Date().toISOString(),
            provider: "stripe",
            providerSessionId: sessionId ?? null,
          },
          metadata: {
            sourceEventId: input.eventId,
            sourceEventType: input.eventType,
          },
        },
        runner,
      );

      if (isExpiry) {
        await this.reimbursementLifecycle.markCheckoutExpired(
          orderId,
          {
            stripeCheckoutSessionId: sessionId ?? null,
            sourceEventId: input.eventId,
            sourceEventType: input.eventType,
          },
          runner,
        );
      } else {
        await this.reimbursementLifecycle.markPaymentFailed(
          orderId,
          {
            stripePaymentIntentId: extractPaymentIntentId(input),
            sourceEventId: input.eventId,
            sourceEventType: input.eventType,
          },
          runner,
        );
      }

      return { kind: "marked_payment_failed" as const };
    });

    // Audit log mirrors the paid path. `transition` distinguishes
    // expiry from failure so on-call can filter by intent.
    if (result.kind === "marked_payment_failed") {
      this.auditLog({
        transition: isExpiry ? "checkout_expired" : "payment_failed",
        orderId: order.id,
        paymentRecordId: openRecord.id,
        pharmacyTenantId: order.pharmacyTenantId,
        patientId: order.patientId,
        provider: "stripe",
        providerSessionId: sessionId ?? null,
        paymentIntentId: null,
        amount: order.totalAmount ?? null,
        currencyCode: order.currencyCode ?? null,
        failureReason: isExpiry ? "expired" : (failureReason ?? null),
        sourceEventId: input.eventId,
        sourceEventType: input.eventType,
        occurredAt: new Date().toISOString(),
      });
    }

    return { orderId, kind: result.kind };
  }

  // =========================================================
  // REFUND / CHARGEBACK / CANCELED paths (PR 6)
  // =========================================================

  private async handleRefundEvent(
    input: PaymentWebhookInput,
  ): Promise<{ orderId: string | null; kind: "marked_refunded" | "no_op" }> {
    const orderId = await this.resolveOrderIdForPostPaymentEvent(input);
    if (!orderId) return { orderId: null, kind: "no_op" };

    const paymentIntentId = extractPaymentIntentIdFromCharge(input);
    const refundId = extractRefundId(input);
    const record = await this.paymentRecordRepo.findSucceededForOrder(orderId);
    if (!record) return { orderId, kind: "no_op" };

    const result = await this.txRunner(async (runner: QueryRunner) => {
      await this.paymentRecordRepo.markRefunded(
        record.id,
        { refundId, refundedAmount: record.amount },
        runner,
      );
      await this.reimbursementLifecycle.markRefunded(
        orderId,
        {
          stripePaymentIntentId: paymentIntentId,
          refundId,
          sourceEventId: input.eventId,
          sourceEventType: input.eventType,
        },
        runner,
      );
      return { kind: "marked_refunded" as const };
    });

    return { orderId, kind: result.kind };
  }

  private async handleChargebackEvent(
    input: PaymentWebhookInput,
  ): Promise<{ orderId: string | null; kind: "marked_chargeback" | "no_op" }> {
    const orderId = await this.resolveOrderIdForPostPaymentEvent(input);
    if (!orderId) return { orderId: null, kind: "no_op" };

    const paymentIntentId = extractPaymentIntentIdFromCharge(input);
    const disputeId = extractDisputeId(input);
    const record = await this.paymentRecordRepo.findSucceededForOrder(orderId);
    if (!record) return { orderId, kind: "no_op" };

    const result = await this.txRunner(async (runner: QueryRunner) => {
      await this.reimbursementLifecycle.markChargebackOpen(
        orderId,
        {
          stripePaymentIntentId: paymentIntentId,
          disputeId,
          sourceEventId: input.eventId,
          sourceEventType: input.eventType,
        },
        runner,
      );
      return { kind: "marked_chargeback" as const };
    });

    return { orderId, kind: result.kind };
  }

  /**
   * `payment_intent.canceled` — treat as failure while awaiting payment,
   * or as a refund signal once the order has moved past checkout.
   */
  private async handlePaymentCanceledEvent(
    input: PaymentWebhookInput,
  ): Promise<
    {
      orderId: string | null;
      kind: "marked_refunded" | "marked_payment_failed" | "no_op";
    }
  > {
    const orderId = extractOrderId(input);
    if (!orderId) return { orderId: null, kind: "no_op" };

    const order = await this.orderRepo.findById(orderId);
    if (!order) return { orderId, kind: "no_op" };

    if (order.status === "awaiting_payment") {
      return this.handleFailureOrExpiryEvent({
        ...input,
        eventType: "payment_intent.payment_failed",
      });
    }

    const paymentIntentId = extractPaymentIntentId(input);
    const record = await this.paymentRecordRepo.findSucceededForOrder(orderId);
    if (!record) return { orderId, kind: "no_op" };

    const result = await this.txRunner(async (runner: QueryRunner) => {
      await this.paymentRecordRepo.markRefunded(record.id, {}, runner);
      await this.reimbursementLifecycle.markRefunded(
        orderId,
        {
          stripePaymentIntentId: paymentIntentId,
          sourceEventId: input.eventId,
          sourceEventType: input.eventType,
        },
        runner,
      );
      return { kind: "marked_refunded" as const };
    });

    return { orderId, kind: result.kind };
  }

  private async resolveOrderIdForPostPaymentEvent(
    input: PaymentWebhookInput,
  ): Promise<string | null> {
    const fromMetadata = extractOrderId(input);
    if (fromMetadata) return fromMetadata;

    const paymentIntentId = extractPaymentIntentIdFromCharge(input);
    if (!paymentIntentId) return null;

    const record = await this.paymentRecordRepo.findByPaymentIntentId(
      paymentIntentId,
    );
    return record?.orderId ?? null;
  }
}

// ===========================================================
// Pure helpers — extract fields out of the verified event body.
// Kept as plain functions so service tests can fabricate inputs
// without importing the Stripe SDK.
// ===========================================================

function extractOrderId(input: PaymentWebhookInput): string | null {
  const metadata = (input.object as { metadata?: Record<string, unknown> }).metadata;
  if (!metadata) return null;
  const orderId = metadata.order_id ?? metadata.orderId;
  return typeof orderId === "string" && orderId.length > 0 ? orderId : null;
}

/**
 * Returns the Stripe Checkout Session id when the event was a
 * checkout.session.* event. For payment_intent.* events, returns
 * null — we look the record up by orderId instead.
 */
function extractCheckoutSessionId(input: PaymentWebhookInput): string | null {
  if (!input.eventType.startsWith("checkout.session.")) return null;
  const id = (input.object as { id?: unknown }).id;
  return typeof id === "string" && id.startsWith("cs_") ? id : null;
}

/**
 * Returns the Stripe PaymentIntent id when present on the event.
 * - On checkout.session.completed, the session payload includes
 *   `payment_intent` (the pi_xxx id).
 * - On payment_intent.succeeded, `object.id` IS the pi_xxx.
 */
function extractPaymentIntentId(input: PaymentWebhookInput): string | null {
  const obj = input.object as Record<string, unknown>;
  if (input.eventType.startsWith("payment_intent.")) {
    const id = obj.id;
    return typeof id === "string" && id.startsWith("pi_") ? id : null;
  }
  const pi = obj.payment_intent;
  if (typeof pi === "string" && pi.startsWith("pi_")) return pi;
  if (pi && typeof pi === "object") {
    const piId = (pi as { id?: unknown }).id;
    if (typeof piId === "string" && piId.startsWith("pi_")) return piId;
  }
  return null;
}

function extractPaymentIntentIdFromCharge(
  input: PaymentWebhookInput,
): string | null {
  return extractPaymentIntentId(input);
}

function extractRefundId(input: PaymentWebhookInput): string | null {
  const obj = input.object as Record<string, unknown>;
  const id = obj.id;
  if (typeof id === "string" && id.startsWith("re_")) return id;
  const refunds = obj.refunds;
  if (refunds && typeof refunds === "object") {
    const data = (refunds as { data?: unknown[] }).data;
    const first = data?.[0];
    if (first && typeof first === "object") {
      const refundId = (first as { id?: unknown }).id;
      if (typeof refundId === "string") return refundId;
    }
  }
  return null;
}

function extractDisputeId(input: PaymentWebhookInput): string | null {
  const obj = input.object as Record<string, unknown>;
  const id = obj.id;
  return typeof id === "string" && id.startsWith("dp_") ? id : null;
}

/**
 * Best-effort short failure reason for the patient UI. We only
 * read what's safe to expose; full error details stay server-side
 * in the verified event payload.
 */
function extractFailureReason(input: PaymentWebhookInput): string | null {
  const obj = input.object as Record<string, unknown>;
  // payment_intent.payment_failed shape: object.last_payment_error.code
  const lpe = obj.last_payment_error;
  if (lpe && typeof lpe === "object") {
    const code = (lpe as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
  }
  return null;
}

/**
 * Slim per-line summary that ships with the order.paid outbox
 * event. Excludes pharmacist-internal fields (stockItemId,
 * reimbursementRate) — downstream notification handlers shouldn't
 * see those, mirroring the patient-info DTO discipline from PR #35.
 */
function buildLineItemSummary(items: PharmacyOrderItem[]) {
  return items.map((it) => ({
    orderItemId: it.id,
    prescriptionItemId: it.prescriptionItemId,
    medicationName: it.dispensedMedicationName,
    isGenericSubstitution: it.isGenericSubstitution,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    status: it.status,
  }));
}
