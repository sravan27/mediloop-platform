/**
 * PR-8 — unit tests for MarketplaceStripeCheckoutProvider.
 */
import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  MarketplaceStripeCheckoutProvider,
  type MarketplaceStripeCheckoutClient,
  type MarketplaceStripeCheckoutSession,
} from "../../../backend/modules/marketplace/services/marketplaceStripeCheckoutProvider.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function makeClient(
  responder: (
    params: Record<string, unknown>,
    options?: { idempotencyKey?: string },
  ) => MarketplaceStripeCheckoutSession | Promise<MarketplaceStripeCheckoutSession>,
): MarketplaceStripeCheckoutClient & {
  calls: Array<{
    params: Record<string, unknown>;
    options?: { idempotencyKey?: string };
  }>;
  retrieveCalls: string[];
} {
  const calls: Array<{
    params: Record<string, unknown>;
    options?: { idempotencyKey?: string };
  }> = [];
  const retrieveCalls: string[] = [];
  return {
    calls,
    retrieveCalls,
    create(params, options) {
      calls.push({ params, options });
      return Promise.resolve(responder(params, options));
    },
    retrieve(sessionId) {
      retrieveCalls.push(sessionId);
      return Promise.resolve({
        id: sessionId,
        url: `https://checkout.stripe.test/c/pay/${sessionId}`,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      });
    },
  };
}

Deno.test({
  ...testOpts,
  name: "MarketplaceStripeCheckoutProvider — builds line items from order items in cents",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_001",
      url: "https://checkout.stripe.test/cs_test_001",
      expires_at: 1_800_000_000,
      status: "open",
    }));
    const provider = new MarketplaceStripeCheckoutProvider(client);
    const result = await provider.createCheckoutSession({
      orderId: "order-uuid",
      buyerUserId: "buyer-uuid",
      customerProfileId: "profile-uuid",
      currency: "EUR",
      lineItems: [
        { quantity: 2, unitPriceAmount: 1999, displayName: "Test Product" },
        { quantity: 1, unitPriceAmount: 500, displayName: "Another Item" },
      ],
      successUrl: "http://localhost:3004/account/orders/order-uuid/success",
      cancelUrl: "http://localhost:3004/account/orders/order-uuid/cancel",
      idempotencyKey: "marketplace-order:order-uuid:payment-request",
    });

    assertStrictEquals(result.checkoutUrl, "https://checkout.stripe.test/cs_test_001");
    const params = client.calls[0]?.params;
    const lineItems = params?.line_items as Array<Record<string, unknown>>;
    assertEquals(lineItems.length, 2);
    assertEquals(
      (lineItems[0].price_data as Record<string, unknown>).unit_amount,
      1999,
    );
    assertEquals(lineItems[0].quantity, 2);
    assertEquals(
      ((lineItems[0].price_data as Record<string, unknown>).product_data as Record<
        string,
        unknown
      >).name,
      "Test Product",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "MarketplaceStripeCheckoutProvider — metadata contains safe IDs only",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_meta",
      url: "https://checkout.stripe.test/cs_test_meta",
      status: "open",
    }));
    const provider = new MarketplaceStripeCheckoutProvider(client);
    await provider.createCheckoutSession({
      orderId: "order-abc",
      buyerUserId: "user-abc",
      customerProfileId: "profile-abc",
      currency: "EUR",
      lineItems: [{ quantity: 1, unitPriceAmount: 1000, displayName: "Item" }],
      successUrl: "http://localhost/success",
      cancelUrl: "http://localhost/cancel",
      idempotencyKey: "key-1",
    });

    const metadata = client.calls[0]?.params.metadata as Record<string, string>;
    assertEquals(metadata.marketplace_order_id, "order-abc");
    assertEquals(metadata.buyer_user_id, "user-abc");
    assertEquals(metadata.customer_profile_id, "profile-abc");
    assertEquals(metadata.patient_id, undefined);
    assertEquals(metadata.pharmacy_tenant_id, undefined);
  },
});

Deno.test({
  ...testOpts,
  name: "MarketplaceStripeCheckoutProvider — forwards idempotency key",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_idem",
      url: "https://checkout.stripe.test/cs_test_idem",
      status: "open",
    }));
    const provider = new MarketplaceStripeCheckoutProvider(client);
    await provider.createCheckoutSession({
      orderId: "order-1",
      buyerUserId: "user-1",
      customerProfileId: "profile-1",
      currency: "EUR",
      lineItems: [{ quantity: 1, unitPriceAmount: 100, displayName: "X" }],
      successUrl: "http://localhost/success",
      cancelUrl: "http://localhost/cancel",
      idempotencyKey: "marketplace-order:order-1:payment-request",
    });

    assertEquals(
      client.calls[0]?.options?.idempotencyKey,
      "marketplace-order:order-1:payment-request",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "MarketplaceStripeCheckoutProvider — retrieveOpenSession returns null when expired",
  async fn() {
    const client = makeClient(() => ({
      id: "unused",
      url: "https://checkout.stripe.test/unused",
      status: "open",
    }));
    client.retrieve = (sessionId) =>
      Promise.resolve({
        id: sessionId,
        url: "https://checkout.stripe.test/expired",
        expires_at: 1,
        status: "open",
      });

    const provider = new MarketplaceStripeCheckoutProvider(client);
    const result = await provider.retrieveOpenSession("cs_expired");
    assertEquals(result, null);
  },
});

Deno.test({
  ...testOpts,
  name: "MarketplaceStripeCheckoutProvider — rejects zero total",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test",
      url: "https://checkout.stripe.test/cs_test",
      status: "open",
    }));
    const provider = new MarketplaceStripeCheckoutProvider(client);
    await assertRejects(
      () =>
        provider.createCheckoutSession({
          orderId: "order-1",
          buyerUserId: "user-1",
          customerProfileId: "profile-1",
          currency: "EUR",
          lineItems: [],
          successUrl: "http://localhost/success",
          cancelUrl: "http://localhost/cancel",
          idempotencyKey: "key",
        }),
      Error,
      "at least one line item",
    );
  },
});
