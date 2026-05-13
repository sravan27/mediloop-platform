import { StripeOrderAdapter } from "./stripeAdapter.ts";
import type {
  PaymentProviderAdapter,
  SupportedPaymentProvider,
} from "./paymentProviderAdapter.ts";

export type {
  CheckoutSessionResult,
  CreateOrderCheckoutInput,
  MoneyAmount,
  PaymentProviderAdapter,
  RefundInput,
  RefundResult,
  SupportedPaymentProvider,
  WebhookVerificationResult,
  WebhookVerifyInput,
} from "./paymentProviderAdapter.ts";
export { StripeOrderAdapter } from "./stripeAdapter.ts";

/**
 * Registry of available payment adapters. Routes / services should resolve
 * via `getPaymentAdapter()` rather than instantiating adapters directly so
 * the choice is centralised.
 *
 * Phase 1 ships only Stripe (per user decision: "Use Stripe as the default
 * provider for now, but implement the payment provider through an adapter
 * interface so Mollie/Adyen can be added later").
 */
const adapters: Record<SupportedPaymentProvider, PaymentProviderAdapter | null> = {
  stripe: null,
  mollie: null,
  adyen: null,
};

export function getPaymentAdapter(
  provider: SupportedPaymentProvider = defaultPaymentProvider(),
): PaymentProviderAdapter {
  if (!adapters[provider]) {
    switch (provider) {
      case "stripe":
        adapters.stripe = new StripeOrderAdapter();
        break;
      case "mollie":
      case "adyen":
        throw new Error(
          `Payment provider "${provider}" is not implemented yet — only 'stripe' is available in Phase 1`,
        );
    }
  }
  return adapters[provider]!;
}

export function defaultPaymentProvider(): SupportedPaymentProvider {
  const fromEnv = Deno.env.get("PAYMENT_PROVIDER")?.toLowerCase();
  if (fromEnv === "mollie" || fromEnv === "adyen") return fromEnv;
  return "stripe";
}
