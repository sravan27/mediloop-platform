import {
  assert,
  assertEquals,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  defaultPaymentProvider,
  getPaymentAdapter,
  StripeOrderAdapter,
} from "../../../backend/modules/prescriptions/payments/index.ts";

Deno.test("defaultPaymentProvider — defaults to stripe when PAYMENT_PROVIDER unset", () => {
  const original = Deno.env.get("PAYMENT_PROVIDER");
  Deno.env.delete("PAYMENT_PROVIDER");
  try {
    assertEquals(defaultPaymentProvider(), "stripe");
  } finally {
    if (original !== undefined) Deno.env.set("PAYMENT_PROVIDER", original);
  }
});

Deno.test("defaultPaymentProvider — honours PAYMENT_PROVIDER env (case-insensitive)", () => {
  const original = Deno.env.get("PAYMENT_PROVIDER");
  try {
    Deno.env.set("PAYMENT_PROVIDER", "MOLLIE");
    assertEquals(defaultPaymentProvider(), "mollie");
    Deno.env.set("PAYMENT_PROVIDER", "adyen");
    assertEquals(defaultPaymentProvider(), "adyen");
  } finally {
    if (original !== undefined) Deno.env.set("PAYMENT_PROVIDER", original);
    else Deno.env.delete("PAYMENT_PROVIDER");
  }
});

Deno.test("getPaymentAdapter('stripe') — returns a StripeOrderAdapter singleton", () => {
  const a = getPaymentAdapter("stripe");
  const b = getPaymentAdapter("stripe");
  assert(a instanceof StripeOrderAdapter);
  assertEquals(a, b);
  assertEquals(a.name, "stripe");
});

Deno.test("getPaymentAdapter('mollie' / 'adyen') — throws until implemented", () => {
  assertThrows(() => getPaymentAdapter("mollie"), Error, "not implemented");
  assertThrows(() => getPaymentAdapter("adyen"), Error, "not implemented");
});

Deno.test("StripeOrderAdapter.isConfigured — reflects STRIPE_SECRET_KEY env", () => {
  const original = Deno.env.get("STRIPE_SECRET_KEY");
  try {
    Deno.env.delete("STRIPE_SECRET_KEY");
    const adapter = new StripeOrderAdapter();
    assertEquals(adapter.isConfigured(), false);

    Deno.env.set("STRIPE_SECRET_KEY", "sk_test_dummy");
    const adapter2 = new StripeOrderAdapter();
    assertEquals(adapter2.isConfigured(), true);
  } finally {
    if (original !== undefined) Deno.env.set("STRIPE_SECRET_KEY", original);
    else Deno.env.delete("STRIPE_SECRET_KEY");
  }
});

Deno.test({
  name: "StripeOrderAdapter.verifyWebhook — returns invalid when STRIPE_WEBHOOK_SECRET missing",
  // The Stripe esm module starts background HTTP connections we don't control;
  // suppress Deno's resource-leak detection here.
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    const original = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    Deno.env.delete("STRIPE_WEBHOOK_SECRET");
    try {
      const adapter = new StripeOrderAdapter();
      const result = await adapter.verifyWebhook({
        rawBody: "{}",
        signature: "t=1,v1=deadbeef",
      });
      assertEquals(result.valid, false);
      if (!result.valid) {
        assertEquals(result.reason.includes("STRIPE_WEBHOOK_SECRET"), true);
      }
    } finally {
      if (original !== undefined) Deno.env.set("STRIPE_WEBHOOK_SECRET", original);
    }
  },
});
