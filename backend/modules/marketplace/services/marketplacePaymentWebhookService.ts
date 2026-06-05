/**
 * PR-9 — Stripe webhook paid lifecycle for marketplace orders.
 *
 * Reuses the global `stripe_webhook_events` ledger for idempotency.
 * Webhook is source of truth — success page does not mark orders paid.
 */

import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { StripeWebhookEventRepository } from "../../prescriptions/repositories/stripeWebhookEventRepository.ts";
import type {
  PaymentWebhookInput,
  WebhookProcessingOutcome,
} from "../../prescriptions/types/index.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";
import { ensureSellerFulfilmentsForPaidOrder } from "./marketplaceSellerFulfilmentCreationService.ts";
import { recordSupplierAnalyticsForPaidOrder } from "./marketplaceSupplierAnalyticsRecorder.ts";
import { emitSupplierOrderPaidWebhook } from "./marketplaceSupplierWebhookEventBridge.ts";

const PAID_EVENT_TYPES = new Set<string>([
  "checkout.session.completed",
  "payment_intent.succeeded",
]);

const HANDLED_EVENT_TYPES = new Set<string>([
  ...PAID_EVENT_TYPES,
]);

type MarketplaceOrderRow = {
  id: string;
  customer_profile_id: string;
  buyer_user_id: string;
  status: string;
  currency: string;
  total_amount: number;
  payment_status: string;
  payment_provider: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
};

export class MarketplacePaymentWebhookService {
  constructor(
    private readonly webhookEventRepo: StripeWebhookEventRepository =
      new StripeWebhookEventRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly txRunner: typeof withTransaction = withTransaction,
  ) {}

  async handleEvent(input: PaymentWebhookInput): Promise<WebhookProcessingOutcome> {
    const { inserted } = await this.webhookEventRepo.tryInsertReceived({
      eventId: input.eventId,
      eventType: input.eventType,
      rawPayload: input.rawEvent,
    });

    if (!inserted) {
      return { outcome: "duplicate", eventId: input.eventId };
    }

    if (!HANDLED_EVENT_TYPES.has(input.eventType)) {
      await this.webhookEventRepo.markProcessed(input.eventId);
      return {
        outcome: "ignored",
        eventType: input.eventType,
        reason: "not_handled_marketplace_pr9",
      };
    }

    try {
      const result = await this.handlePaidEvent(input);
      await this.webhookEventRepo.markProcessed(input.eventId);
      return {
        outcome: "processed",
        orderId: result.orderId,
        transition: result.kind,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.webhookEventRepo.markFailed(input.eventId, message);
      return { outcome: "failed", eventId: input.eventId, error: message };
    }
  }

  private async handlePaidEvent(
    input: PaymentWebhookInput,
  ): Promise<{ orderId: string | null; kind: "marked_paid" | "no_op" }> {
    const orderId = extractMarketplaceOrderId(input);
    if (!orderId) {
      throw new Error("missing_marketplace_order_id_metadata");
    }

    const order = await loadMarketplaceOrder(orderId);
    if (!order) {
      throw new Error("marketplace_order_not_found");
    }

    if (order.status === "paid" && order.payment_status === "paid") {
      return { orderId, kind: "no_op" };
    }

    if (order.status === "cancelled" || order.status === "failed") {
      throw new Error(`order_not_payable_status_${order.status}`);
    }

    if (order.status !== "awaiting_payment") {
      throw new Error(`order_not_awaiting_payment_${order.status}`);
    }

    if (
      order.payment_provider != null &&
      order.payment_provider !== "stripe"
    ) {
      throw new Error("payment_provider_mismatch");
    }

    const sessionId = extractCheckoutSessionId(input);
    const paymentIntentId = extractPaymentIntentId(input);
    const amountCents = extractAmountCents(input);
    const currency = extractCurrency(input);

    if (input.eventType === "checkout.session.completed") {
      if (!sessionId) {
        throw new Error("missing_checkout_session_id");
      }
      if (
        order.stripe_checkout_session_id != null &&
        order.stripe_checkout_session_id !== sessionId
      ) {
        throw new Error("checkout_session_id_mismatch");
      }
    } else if (input.eventType === "payment_intent.succeeded") {
      if (!paymentIntentId) {
        throw new Error("missing_payment_intent_id");
      }
      if (
        order.stripe_payment_intent_id != null &&
        order.stripe_payment_intent_id !== paymentIntentId &&
        order.payment_status === "paid"
      ) {
        throw new Error("payment_intent_id_mismatch");
      }
    }

    if (amountCents == null || !Number.isFinite(amountCents)) {
      throw new Error("missing_payment_amount");
    }
    if (amountCents !== order.total_amount) {
      throw new Error("payment_amount_mismatch");
    }

    if (!currency) {
      throw new Error("missing_payment_currency");
    }
    if (currency.toUpperCase() !== order.currency.toUpperCase()) {
      throw new Error("payment_currency_mismatch");
    }

    const paymentReference = sessionId ?? paymentIntentId ?? null;

    const marked = await this.txRunner(async (runner: QueryRunner) => {
      const updated = await runner.query(
        `UPDATE marketplace.orders
         SET status = 'paid',
             payment_status = 'paid',
             paid_at = now(),
             payment_provider = COALESCE(payment_provider, 'stripe'),
             payment_reference = COALESCE($2, payment_reference),
             stripe_checkout_session_id = COALESCE(stripe_checkout_session_id, $3),
             stripe_payment_intent_id = COALESCE($4, stripe_payment_intent_id),
             updated_at = now()
         WHERE id = $1::uuid
           AND status = 'awaiting_payment'
         RETURNING id::text, buyer_user_id::text, customer_profile_id::text,
                   total_amount, currency, paid_at::text`,
        [order.id, paymentReference, sessionId, paymentIntentId],
      );

      if (!updated.rows.length) {
        const current = await loadMarketplaceOrder(order.id, runner);
        if (current?.status === "paid") {
          await ensureSellerFulfilmentsForPaidOrder(order.id, runner);
          return { kind: "no_op" as const };
        }
        throw new Error("order_paid_transition_failed");
      }

      const row = updated.rows[0] as Record<string, unknown>;

      await ensureSellerFulfilmentsForPaidOrder(order.id, runner);

      recordSupplierAnalyticsForPaidOrder(
        order.id,
        String(row.customer_profile_id),
      ).catch((err) => {
        console.error("[marketplacePaymentWebhook] order_paid analytics failed:", err);
      });

      emitSupplierOrderPaidWebhook({
        orderId: order.id,
        currency: String(row.currency),
        totalAmount: Number(row.total_amount),
        paidAt: String(row.paid_at),
      });

      await this.outbox.appendEvent(
        {
          eventType: "marketplace_order.paid",
          aggregateType: "marketplace_order",
          aggregateId: order.id,
          tenantId: null,
          payload: {
            order_id: order.id,
            buyer_user_id: String(row.buyer_user_id),
            customer_profile_id: String(row.customer_profile_id),
            total_amount: Number(row.total_amount),
            currency: String(row.currency),
            paid_at: String(row.paid_at),
          },
          metadata: {
            sourceEventId: input.eventId,
            sourceEventType: input.eventType,
          },
        },
        runner,
      );

      return { kind: "marked_paid" as const };
    });

    return {
      orderId,
      kind: marked.kind === "no_op" ? "no_op" : "marked_paid",
    };
  }
}

async function loadMarketplaceOrder(
  orderId: string,
  runner: Pick<QueryRunner, "query"> = postgresService,
): Promise<MarketplaceOrderRow | null> {
  const result = await runner.query(
    `SELECT id::text, customer_profile_id::text, buyer_user_id::text,
            status, currency, total_amount, payment_status,
            payment_provider, stripe_checkout_session_id,
            stripe_payment_intent_id
     FROM marketplace.orders
     WHERE id = $1::uuid
     LIMIT 1`,
    [orderId],
  );
  if (!result.rows.length) return null;
  const row = result.rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    customer_profile_id: String(row.customer_profile_id),
    buyer_user_id: String(row.buyer_user_id),
    status: String(row.status),
    currency: String(row.currency ?? "EUR"),
    total_amount: Number(row.total_amount),
    payment_status: String(row.payment_status),
    payment_provider: row.payment_provider == null
      ? null
      : String(row.payment_provider),
    stripe_checkout_session_id: row.stripe_checkout_session_id == null
      ? null
      : String(row.stripe_checkout_session_id),
    stripe_payment_intent_id: row.stripe_payment_intent_id == null
      ? null
      : String(row.stripe_payment_intent_id),
  };
}

export function extractMarketplaceOrderId(
  input: PaymentWebhookInput,
): string | null {
  const metadata = (input.object as { metadata?: Record<string, unknown> })
    .metadata;
  if (!metadata) return null;
  const raw = metadata.marketplace_order_id ?? metadata.marketplaceOrderId;
  if (raw == null) return null;
  const id = String(raw).trim();
  return id.length ? id : null;
}

function extractCheckoutSessionId(input: PaymentWebhookInput): string | null {
  if (input.eventType === "checkout.session.completed") {
    const id = (input.object as { id?: unknown }).id;
    return id == null ? null : String(id);
  }
  const session = (input.object as { checkout_session?: unknown })
    .checkout_session;
  if (typeof session === "string" && session.trim()) return session.trim();
  return null;
}

function extractPaymentIntentId(input: PaymentWebhookInput): string | null {
  const pi = (input.object as { payment_intent?: unknown }).payment_intent;
  if (typeof pi === "string" && pi.trim()) return pi.trim();
  if (pi && typeof pi === "object" && (pi as { id?: unknown }).id) {
    return String((pi as { id: unknown }).id);
  }
  if (input.eventType === "payment_intent.succeeded") {
    const id = (input.object as { id?: unknown }).id;
    return id == null ? null : String(id);
  }
  return null;
}

function extractAmountCents(input: PaymentWebhookInput): number | null {
  const obj = input.object as {
    amount_total?: unknown;
    amount?: unknown;
  };
  if (obj.amount_total != null) {
    const n = Number(obj.amount_total);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  if (obj.amount != null) {
    const n = Number(obj.amount);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function extractCurrency(input: PaymentWebhookInput): string | null {
  const currency = (input.object as { currency?: unknown }).currency;
  if (currency == null) return null;
  const c = String(currency).trim();
  return c.length ? c : null;
}

let cachedService: MarketplacePaymentWebhookService | null = null;

export function defaultMarketplacePaymentWebhookService(): MarketplacePaymentWebhookService {
  if (!cachedService) {
    cachedService = new MarketplacePaymentWebhookService();
  }
  return cachedService;
}

export function _resetMarketplacePaymentWebhookServiceForTests(): void {
  cachedService = null;
}
