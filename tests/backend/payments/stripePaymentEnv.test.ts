import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  collectStripePaymentEnvIssues,
  isStripeConnectEnabled,
  isStripeOrderPaymentsEnabled,
  isStripeSubscriptionBillingEnabled,
} from "../../../backend/modules/payments/services/stripePaymentEnv.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => void | Promise<void>,
): Promise<void> {
  const saved = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    saved.set(key, Deno.env.get(key));
    if (value === undefined) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  return Promise.resolve(fn()).finally(() => {
    for (const [key, value] of saved) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  });
}

Deno.test({
  ...testOpts,
  name: "feature flags default off",
  async fn() {
    await withEnv(
      {
        STRIPE_ORDER_PAYMENTS_ENABLED: undefined,
        STRIPE_SUBSCRIPTION_BILLING_ENABLED: undefined,
        STRIPE_CONNECT_ENABLED: undefined,
      },
      () => {
        assertStrictEquals(isStripeOrderPaymentsEnabled(), false);
        assertStrictEquals(isStripeSubscriptionBillingEnabled(), false);
        assertStrictEquals(isStripeConnectEnabled(), false);
        assertEquals(collectStripePaymentEnvIssues().length, 0);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "order payments enabled requires orders webhook secret and stripe key",
  async fn() {
    await withEnv(
      {
        STRIPE_ORDER_PAYMENTS_ENABLED: "1",
        STRIPE_SECRET_KEY: undefined,
        STRIPE_WEBHOOK_SECRET_ORDERS: undefined,
      },
      () => {
        const codes = collectStripePaymentEnvIssues().map((i) => i.code);
        assertEquals(codes.includes("stripe_secret_required_for_orders"), true);
        assertEquals(codes.includes("orders_webhook_secret_required"), true);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "subscription billing enabled requires subscription webhook secret",
  async fn() {
    await withEnv(
      {
        STRIPE_SUBSCRIPTION_BILLING_ENABLED: "true",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: undefined,
      },
      () => {
        const codes = collectStripePaymentEnvIssues().map((i) => i.code);
        assertEquals(codes.includes("subscription_webhook_secret_required"), true);
        assertEquals(codes.includes("stripe_secret_required_for_subscriptions"), false);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "connect enabled requires connect webhook secret",
  async fn() {
    await withEnv(
      {
        STRIPE_CONNECT_ENABLED: "yes",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET_CONNECT: undefined,
      },
      () => {
        const codes = collectStripePaymentEnvIssues().map((i) => i.code);
        assertEquals(codes.includes("connect_webhook_secret_required"), true);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "all enabled features with secrets pass validation",
  async fn() {
    await withEnv(
      {
        STRIPE_ORDER_PAYMENTS_ENABLED: "1",
        STRIPE_SUBSCRIPTION_BILLING_ENABLED: "1",
        STRIPE_CONNECT_ENABLED: "1",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET_ORDERS: "whsec_orders",
        STRIPE_WEBHOOK_SECRET: "whsec_sub",
        STRIPE_WEBHOOK_SECRET_CONNECT: "whsec_connect",
      },
      () => {
        assertEquals(collectStripePaymentEnvIssues().length, 0);
      },
    );
  },
});
