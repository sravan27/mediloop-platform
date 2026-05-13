/**
 * Phase 2 PR 6a — Stripe adapter for the pharmacy-order checkout flow.
 *
 * NOTE: This is intentionally separate from
 * `backend/modules/payments/services/stripeService.ts`, which
 * handles pharmacy SaaS subscriptions (subscriptions to the
 * partner plan). The schemas, lifecycles, and webhook events of
 * "order checkout" and "saas subscription" diverge enough that
 * keeping them in different files saves us from accidentally
 * tangling the two. They share the underlying Stripe SDK
 * instance via env config only.
 *
 * What this adapter does NOT do:
 *   - It does not parse webhook bodies. Webhook handling lives in
 *     PR 6b. PR 6a only creates outbound checkout sessions.
 *   - It does not retry on Stripe-side failures. The service
 *     layer treats a thrown error as 502 payment_provider_error
 *     and leaves it to the patient / pharmacist to re-trigger.
 *
 * Mockability: the adapter is constructor-injected with a thin
 * `StripeCheckoutClient` interface (just `create`). Tests pass a
 * fake client; production wires the real Stripe SDK.
 */

import type {
  CreateCheckoutSessionInput,
  PaymentProvider,
  PaymentProviderAdapter,
  ProviderCheckoutSession,
} from "../types/index.ts";

/**
 * Minimal client surface this adapter needs from Stripe. The real
 * Stripe SDK's `stripe.checkout.sessions.create` matches this
 * shape; tests substitute a hand-rolled fake.
 *
 * `Idempotency-Key` is passed in the second-argument options bag
 * which Stripe's SDK accepts via the `idempotencyKey` field.
 */
export interface StripeCheckoutClient {
  create(
    params: Record<string, unknown>,
    options?: { idempotencyKey?: string },
  ): Promise<StripeCheckoutSession>;
}

/**
 * Shape of `stripe.checkout.sessions.create` return value. We
 * narrow to the fields PR 6a needs; ignore everything else.
 */
export interface StripeCheckoutSession {
  id: string;
  url: string | null;
  /** Unix seconds. Stripe surfaces this as `expires_at`. */
  expires_at?: number | null;
  status?: string | null;
}

export interface StripePaymentProviderOptions {
  /** Defaults to "stripe". Provided for clarity / future variants. */
  providerLabel?: PaymentProvider;
  /**
   * Maximum amount we'll attempt to charge in one session. Stripe
   * itself caps at very high numbers; we add a defensive ceiling
   * so a buggy upstream can't accidentally create a 999_999 EUR
   * session.
   */
  maxAmount?: number;
}

const DEFAULT_MAX_AMOUNT = 10_000; // EUR; per-order ceiling for MVP

/**
 * Stripe-flavoured implementation of `PaymentProviderAdapter`.
 *
 * Translates a generic `CreateCheckoutSessionInput` into Stripe's
 * `checkout.sessions.create` payload, mode='payment', single
 * line item denominated in the order's currency.
 *
 * The Stripe line item carries a synthetic price (no Stripe Price
 * object) — `price_data` with our total amount in the smallest
 * currency unit (cents for EUR). We don't itemise the basket on
 * Stripe's side; the patient sees "Medications" and the per-line
 * breakdown lives in the Mediloop UI fed from `pharmacy_order_items`.
 */
export class StripePaymentProvider implements PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  private readonly client: StripeCheckoutClient;
  private readonly maxAmount: number;

  constructor(client: StripeCheckoutClient, opts: StripePaymentProviderOptions = {}) {
    this.client = client;
    this.provider = opts.providerLabel ?? "stripe";
    this.maxAmount = opts.maxAmount ?? DEFAULT_MAX_AMOUNT;
  }

  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<ProviderCheckoutSession> {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error(
        `createCheckoutSession: amount must be > 0 (got ${input.amount})`,
      );
    }
    if (input.amount > this.maxAmount) {
      throw new Error(
        `createCheckoutSession: amount ${input.amount} exceeds adapter ceiling ${this.maxAmount}`,
      );
    }
    if (!input.currencyCode || input.currencyCode.length !== 3) {
      throw new Error(
        `createCheckoutSession: invalid currencyCode "${input.currencyCode}"`,
      );
    }
    if (!input.idempotencyKey) {
      throw new Error("createCheckoutSession: idempotencyKey is required");
    }

    const params = {
      mode: "payment",
      // Stripe wants minor units (cents) for EUR. Use Math.round so
      // a 42.5 EUR amount round-trips to 4250 without floating
      // artefacts.
      line_items: [{
        quantity: 1,
        price_data: {
          currency: input.currencyCode.toLowerCase(),
          unit_amount: Math.round(input.amount * 100),
          product_data: {
            name: input.description,
            metadata: {
              order_id: input.orderId,
              pharmacy_tenant_id: input.pharmacyTenantId,
            },
          },
        },
      }],
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      // Round-trips through the webhook in PR 6b. NEVER store PII
      // here; only opaque ids.
      metadata: {
        order_id: input.orderId,
        patient_id: input.patientId,
        pharmacy_tenant_id: input.pharmacyTenantId,
        ...input.metadata,
      },
    };

    const session = await this.client.create(params, {
      idempotencyKey: input.idempotencyKey,
    });

    if (!session.id) {
      throw new Error("createCheckoutSession: Stripe returned no session id");
    }
    if (!session.url) {
      // Stripe's `url` is null when `redirect_on_completion` is set
      // to `if_required`. We always want hosted checkout for PR 6a.
      throw new Error(
        "createCheckoutSession: Stripe returned a session with no hosted URL",
      );
    }

    return {
      provider: this.provider,
      providerRecordId: session.id,
      checkoutUrl: session.url,
      expiresAt: typeof session.expires_at === "number"
        ? new Date(session.expires_at * 1000).toISOString()
        : null,
    };
  }
}
