import Stripe from "https://esm.sh/stripe@14.21.0";
import type {
  CheckoutSessionResult,
  CreateOrderCheckoutInput,
  PaymentProviderAdapter,
  RefundInput,
  RefundResult,
  WebhookVerificationResult,
  WebhookVerifyInput,
} from "./paymentProviderAdapter.ts";

/**
 * Stripe implementation of the payment-provider contract.
 *
 * Why a separate module from `backend/modules/payments/services/stripeService.ts`:
 *   - The existing `stripeService` handles pharmacy *subscription* billing
 *     (recurring SaaS-style). It uses long-lived Customer/Subscription objects.
 *   - This adapter handles one-shot patient *order* checkouts and refunds
 *     (per-prescription transactions).
 *
 * They can later be unified, but for Phase 1 we keep them separate to avoid
 * coupling subscription logic to order logic.
 *
 * Lazy initialisation: we don't instantiate the Stripe client at module load
 * (test environments may not have STRIPE_SECRET_KEY). Construction happens
 * on first use, and `isConfigured()` returns false instead of throwing.
 */
export class StripeOrderAdapter implements PaymentProviderAdapter {
  readonly name = "stripe" as const;

  private client: Stripe | null = null;

  isConfigured(): boolean {
    return Boolean(Deno.env.get("STRIPE_SECRET_KEY"));
  }

  private getClient(): Stripe {
    if (this.client) return this.client;
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if (!key) {
      throw new Error(
        "STRIPE_SECRET_KEY not configured — StripeOrderAdapter cannot be used",
      );
    }
    this.client = new Stripe(key, {
      apiVersion: "2023-10-16",
      httpClient: Stripe.createFetchHttpClient(),
    });
    return this.client;
  }

  async createOrderCheckout(
    input: CreateOrderCheckoutInput,
  ): Promise<CheckoutSessionResult> {
    const stripe = this.getClient();

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        customer_email: input.patientEmail,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: input.amount.currencyCode.toLowerCase(),
              unit_amount: input.amount.amountMinor,
              product_data: {
                name: input.description ?? `Pharmacy order ${input.orderId}`,
              },
            },
          },
        ],
        metadata: {
          mediloop_order_id: input.orderId,
          mediloop_patient_id: input.patientId,
          mediloop_pharmacy_tenant_id: input.pharmacyTenantId,
          ...(input.metadata ?? {}),
        },
      },
      { idempotencyKey: input.idempotencyKey },
    );

    if (!session.url) {
      throw new Error("Stripe Checkout Session created without URL");
    }

    return {
      providerRecordId: session.id,
      checkoutUrl: session.url,
      amount: {
        amountMinor: session.amount_total ?? input.amount.amountMinor,
        currencyCode:
          (session.currency ?? input.amount.currencyCode).toUpperCase(),
      },
      expiresAt:
        session.expires_at != null
          ? new Date(session.expires_at * 1000).toISOString()
          : null,
    };
  }

  async verifyWebhook(
    input: WebhookVerifyInput,
  ): Promise<WebhookVerificationResult> {
    const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (!secret) {
      return { valid: false, reason: "STRIPE_WEBHOOK_SECRET not configured" };
    }
    try {
      const stripe = this.getClient();
      const event = await stripe.webhooks.constructEventAsync(
        input.rawBody,
        input.signature,
        secret,
      );
      return {
        valid: true,
        eventId: event.id,
        eventType: event.type,
        parsed: event as unknown as Record<string, unknown>,
      };
    } catch (err) {
      return {
        valid: false,
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    const stripe = this.getClient();

    const refund = await stripe.refunds.create(
      {
        payment_intent: input.paymentProviderRecordId,
        amount: input.amount?.amountMinor,
        reason: input.reason as Stripe.RefundCreateParams.Reason | undefined,
      },
      { idempotencyKey: input.idempotencyKey },
    );

    const status: RefundResult["status"] =
      refund.status === "succeeded"
        ? "succeeded"
        : refund.status === "failed" || refund.status === "canceled"
          ? "failed"
          : "pending";

    return {
      providerRecordId: refund.id,
      refundedAmount: {
        amountMinor: refund.amount,
        currencyCode: (refund.currency ?? "eur").toUpperCase(),
      },
      status,
    };
  }
}
