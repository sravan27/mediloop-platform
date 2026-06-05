import { getStripeSdk } from "../../payments/services/stripeSdkClient.ts";

export type MarketplaceStripeCardDetails = {
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
};

export type MarketplaceStripeSetupIntent = {
  id: string;
  clientSecret: string | null;
  customerId: string | null;
  status: string;
  paymentMethodId: string | null;
};

export type MarketplaceStripePaymentMethod = {
  id: string;
  type: string;
  customerId: string | null;
  card: MarketplaceStripeCardDetails | null;
};

export interface MarketplacePaymentMethodStripeClient {
  createCustomer(input: {
    email: string;
    name?: string;
    metadata: Record<string, string>;
  }): Promise<{ id: string }>;
  createSetupIntent(customerId: string): Promise<MarketplaceStripeSetupIntent>;
  retrieveSetupIntent(setupIntentId: string): Promise<MarketplaceStripeSetupIntent>;
  retrievePaymentMethod(paymentMethodId: string): Promise<MarketplaceStripePaymentMethod>;
  attachPaymentMethod(paymentMethodId: string, customerId: string): Promise<void>;
  detachPaymentMethod(paymentMethodId: string): Promise<void>;
  setCustomerDefaultPaymentMethod(customerId: string, paymentMethodId: string): Promise<void>;
}

export function defaultMarketplacePaymentMethodStripeClient(): MarketplacePaymentMethodStripeClient {
  const stripe = getStripeSdk();
  return {
    async createCustomer(input) {
      const customer = await stripe.customers.create({
        email: input.email,
        name: input.name,
        metadata: input.metadata,
      });
      return { id: customer.id };
    },
    async createSetupIntent(customerId) {
      const intent = await stripe.setupIntents.create({
        customer: customerId,
        payment_method_types: ["card"],
      });
      return {
        id: intent.id,
        clientSecret: intent.client_secret,
        customerId: typeof intent.customer === "string"
          ? intent.customer
          : intent.customer?.id ?? null,
        status: intent.status,
        paymentMethodId: typeof intent.payment_method === "string"
          ? intent.payment_method
          : intent.payment_method?.id ?? null,
      };
    },
    async retrieveSetupIntent(setupIntentId) {
      const intent = await stripe.setupIntents.retrieve(setupIntentId);
      return {
        id: intent.id,
        clientSecret: intent.client_secret,
        customerId: typeof intent.customer === "string"
          ? intent.customer
          : intent.customer?.id ?? null,
        status: intent.status,
        paymentMethodId: typeof intent.payment_method === "string"
          ? intent.payment_method
          : intent.payment_method?.id ?? null,
      };
    },
    async retrievePaymentMethod(paymentMethodId) {
      const pm = await stripe.paymentMethods.retrieve(paymentMethodId);
      return {
        id: pm.id,
        type: pm.type,
        customerId: typeof pm.customer === "string" ? pm.customer : pm.customer?.id ?? null,
        card: pm.card
          ? {
            brand: pm.card.brand ?? null,
            last4: pm.card.last4 ?? null,
            expMonth: pm.card.exp_month ?? null,
            expYear: pm.card.exp_year ?? null,
          }
          : null,
      };
    },
    async attachPaymentMethod(paymentMethodId, customerId) {
      await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
    },
    async detachPaymentMethod(paymentMethodId) {
      await stripe.paymentMethods.detach(paymentMethodId);
    },
    async setCustomerDefaultPaymentMethod(customerId, paymentMethodId) {
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: paymentMethodId },
      });
    },
  };
}

let injected: MarketplacePaymentMethodStripeClient | null = null;

export function marketplacePaymentMethodStripeClient(): MarketplacePaymentMethodStripeClient {
  return injected ?? defaultMarketplacePaymentMethodStripeClient();
}

export function _setMarketplacePaymentMethodStripeClientForTests(
  client: MarketplacePaymentMethodStripeClient | null,
): void {
  injected = client;
}
