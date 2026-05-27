/**
 * Phase 2 PR 6a — unit tests for StripePaymentProvider.
 *
 * The Stripe SDK is replaced by a hand-rolled `StripeCheckoutClient`
 * implementation that records the call args and returns a canned
 * session. We assert:
 *   - amount is converted to minor units (cents)
 *   - currency is lowercased
 *   - metadata carries orderId / patientId / pharmacyTenantId
 *   - idempotency key is forwarded
 *   - amount/currency/idempotency validation throws before any
 *     Stripe call
 *   - missing session id / url surface as adapter errors
 *   - expires_at is converted to ISO when present, null otherwise
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  StripePaymentProvider,
  type StripeCheckoutClient,
  type StripeCheckoutSession,
} from "../../../backend/modules/prescriptions/services/stripePaymentProvider.ts";
import type { CreateCheckoutSessionInput } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function makeClient(
  responder: (
    params: Record<string, unknown>,
    options?: { idempotencyKey?: string },
  ) => StripeCheckoutSession | Promise<StripeCheckoutSession>,
): StripeCheckoutClient & {
  calls: Array<{
    params: Record<string, unknown>;
    options?: { idempotencyKey?: string };
  }>;
} {
  const calls: Array<{
    params: Record<string, unknown>;
    options?: { idempotencyKey?: string };
  }> = [];
  return {
    calls,
    create(params, options) {
      calls.push({ params, options });
      return Promise.resolve(responder(params, options));
    },
  };
}

const BASE_INPUT: CreateCheckoutSessionInput = {
  orderId: "order-1",
  patientId: "patient-1",
  pharmacyTenantId: "pharm-1",
  amount: 42.5,
  currencyCode: "EUR",
  description: "Medications for prescription P-001",
  idempotencyKey: "order:order-1:attempt:1",
  successUrl: "https://mediloop.test/orders/order-1/paid",
  cancelUrl: "https://mediloop.test/orders/order-1/cancel",
  metadata: { extra: "hello" },
};

Deno.test({
  ...testOpts,
  name: "happy path — minor units; lowercased currency; metadata; idempotencyKey forwarded",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_001",
      url: "https://stripe.test/cs_test_001",
      expires_at: 1_715_000_000,
      status: "open",
    }));
    const provider = new StripePaymentProvider(client);
    const session = await provider.createCheckoutSession(BASE_INPUT);

    assertStrictEquals(session.provider, "stripe");
    assertStrictEquals(session.providerRecordId, "cs_test_001");
    assertStrictEquals(session.checkoutUrl, "https://stripe.test/cs_test_001");
    assertStrictEquals(
      session.expiresAt,
      new Date(1_715_000_000 * 1000).toISOString(),
    );

    assertStrictEquals(client.calls.length, 1);
    const params = client.calls[0].params as {
      mode: string;
      line_items: Array<{
        quantity: number;
        price_data: {
          currency: string;
          unit_amount: number;
          product_data: { name: string; metadata: Record<string, string> };
        };
      }>;
      success_url: string;
      cancel_url: string;
      metadata: Record<string, string>;
    };

    assertStrictEquals(params.mode, "payment");
    assertStrictEquals(params.line_items[0].quantity, 1);
    assertStrictEquals(params.line_items[0].price_data.currency, "eur");
    assertStrictEquals(params.line_items[0].price_data.unit_amount, 4250);
    assertStrictEquals(
      params.line_items[0].price_data.product_data.name,
      "Medications for prescription P-001",
    );
    assertStrictEquals(
      params.line_items[0].price_data.product_data.metadata.order_id,
      "order-1",
    );
    assertStrictEquals(params.success_url, BASE_INPUT.successUrl);
    assertStrictEquals(params.cancel_url, BASE_INPUT.cancelUrl);
    assertStrictEquals(params.metadata.order_id, "order-1");
    assertStrictEquals(params.metadata.patient_id, "patient-1");
    assertStrictEquals(params.metadata.pharmacy_tenant_id, "pharm-1");
    assertStrictEquals(params.metadata.extra, "hello");
    assertStrictEquals(
      client.calls[0].options?.idempotencyKey,
      "order:order-1:attempt:1",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "expires_at omitted by Stripe -> session.expiresAt = null",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_002",
      url: "https://stripe.test/cs_test_002",
      // no expires_at
    }));
    const provider = new StripePaymentProvider(client);
    const session = await provider.createCheckoutSession(BASE_INPUT);
    assertStrictEquals(session.expiresAt, null);
  },
});

Deno.test({
  ...testOpts,
  name: "amount must be > 0",
  async fn() {
    const client = makeClient(() => ({ id: "x", url: "y" }));
    const provider = new StripePaymentProvider(client);
    await assertRejects(
      () => provider.createCheckoutSession({ ...BASE_INPUT, amount: 0 }),
      Error,
      "amount must be > 0",
    );
    await assertRejects(
      () => provider.createCheckoutSession({ ...BASE_INPUT, amount: -1 }),
      Error,
      "amount must be > 0",
    );
    assertStrictEquals(client.calls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "amount above adapter ceiling rejects without Stripe call",
  async fn() {
    const client = makeClient(() => ({ id: "x", url: "y" }));
    const provider = new StripePaymentProvider(client, { maxAmount: 100 });
    await assertRejects(
      () => provider.createCheckoutSession({ ...BASE_INPUT, amount: 250 }),
      Error,
      "exceeds adapter ceiling",
    );
    assertStrictEquals(client.calls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "invalid currency rejects without Stripe call",
  async fn() {
    const client = makeClient(() => ({ id: "x", url: "y" }));
    const provider = new StripePaymentProvider(client);
    await assertRejects(
      () =>
        provider.createCheckoutSession({ ...BASE_INPUT, currencyCode: "EUROS" }),
      Error,
      "invalid currencyCode",
    );
    assertStrictEquals(client.calls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "missing idempotencyKey rejects without Stripe call",
  async fn() {
    const client = makeClient(() => ({ id: "x", url: "y" }));
    const provider = new StripePaymentProvider(client);
    await assertRejects(
      () =>
        provider.createCheckoutSession({ ...BASE_INPUT, idempotencyKey: "" }),
      Error,
      "idempotencyKey is required",
    );
    assertStrictEquals(client.calls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "Stripe returns session without url -> adapter error",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_003",
      url: null,
    }));
    const provider = new StripePaymentProvider(client);
    await assertRejects(
      () => provider.createCheckoutSession(BASE_INPUT),
      Error,
      "no hosted URL",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "Stripe returns session without id -> adapter error",
  async fn() {
    const client = makeClient(() => ({
      id: "",
      url: "https://stripe.test/whatever",
    }));
    const provider = new StripePaymentProvider(client);
    await assertRejects(
      () => provider.createCheckoutSession(BASE_INPUT),
      Error,
      "no session id",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "amount uses Math.round on minor units",
  async fn() {
    const client = makeClient(() => ({
      id: "cs_test_004",
      url: "https://stripe.test/cs_test_004",
    }));
    const provider = new StripePaymentProvider(client);
    // 0.10 + 0.20 + 0.05 = 0.35 in math, sometimes 0.34999... in IEEE 754.
    await provider.createCheckoutSession({ ...BASE_INPUT, amount: 0.1 + 0.2 + 0.05 });
    const params = client.calls[0].params as {
      line_items: Array<{ price_data: { unit_amount: number } }>;
    };
    assertEquals(params.line_items[0].price_data.unit_amount, 35);
  },
});
