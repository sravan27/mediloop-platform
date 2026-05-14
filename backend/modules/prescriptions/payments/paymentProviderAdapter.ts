/**
 * Payment-provider adapter contract.
 *
 * Per user decision: "implement the payment provider through an adapter
 * interface so Mollie/Adyen can be added later without changing order logic."
 *
 * Implementations live in sibling files (e.g. `stripeAdapter.ts`). The
 * pharmacy-order Phase 3/5 services depend only on this interface, never on
 * a concrete provider, so swapping or adding providers is purely additive.
 *
 * Persistence:
 *   Every call that produces a provider artefact (PaymentIntent, Checkout
 *   Session, refund) writes a row to `payment_provider_records`
 *   (migration_075). Adapters MUST be idempotent: calling
 *   `createOrderCheckout` twice with the same `orderId` and
 *   `idempotencyKey` returns the same provider record id.
 */

export type SupportedPaymentProvider = "stripe" | "mollie" | "adyen";

export interface MoneyAmount {
  /** Smallest currency unit (cents). Stripe-compatible. */
  amountMinor: number;
  /** ISO-4217 three-letter code (e.g. 'EUR'). */
  currencyCode: string;
}

export interface CreateOrderCheckoutInput {
  orderId: string;
  patientId: string;
  patientEmail: string;
  pharmacyTenantId: string;
  amount: MoneyAmount;
  successUrl: string;
  cancelUrl: string;
  /** Stable per (orderId, payment attempt) — provider-level dedupe key. */
  idempotencyKey: string;
  /** Optional human-readable label shown to the patient on the checkout page. */
  description?: string;
  /** Slim metadata (no PII / no clinical data) passed through to the provider. */
  metadata?: Record<string, string>;
}

export interface CheckoutSessionResult {
  /** Provider record id (e.g. Stripe Checkout Session id). */
  providerRecordId: string;
  /** URL the patient is redirected to. */
  checkoutUrl: string;
  /** Amount as understood by the provider (reflects fx / rounding). */
  amount: MoneyAmount;
  /** Time after which the checkout link is no longer guaranteed valid. */
  expiresAt: string | null;
}

export type WebhookVerificationResult =
  | {
    valid: true;
    eventId: string;
    eventType: string;
    /** Provider-specific payload — adapter-normalised when possible. */
    parsed: Record<string, unknown>;
  }
  | { valid: false; reason: string };

export interface WebhookVerifyInput {
  /** Raw request body (must be the *unparsed* string Stripe et al. signed). */
  rawBody: string;
  /** Signature header value (e.g. 'Stripe-Signature'). */
  signature: string;
}

export interface RefundInput {
  /** Original successful payment record id. */
  paymentProviderRecordId: string;
  /** Refund amount. Omit for a full refund. */
  amount?: MoneyAmount;
  idempotencyKey: string;
  reason?: string;
}

export interface RefundResult {
  providerRecordId: string;
  refundedAmount: MoneyAmount;
  status: "succeeded" | "pending" | "failed";
}

export interface PaymentProviderAdapter {
  readonly name: SupportedPaymentProvider;
  /**
   * Whether this adapter is currently configured (env vars present, signing
   * secret loaded, etc.). Used by the routing layer to fail fast with a
   * 503 instead of erroring deep inside an HTTP call.
   */
  isConfigured(): boolean;

  createOrderCheckout(
    input: CreateOrderCheckoutInput,
  ): Promise<CheckoutSessionResult>;

  verifyWebhook(input: WebhookVerifyInput): Promise<WebhookVerificationResult>;

  refund(input: RefundInput): Promise<RefundResult>;
}
