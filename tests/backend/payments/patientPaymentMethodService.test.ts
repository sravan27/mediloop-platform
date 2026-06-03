import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type Stripe from "https://esm.sh/stripe@14.21.0";
import { paymentMethodUsedByActiveSubscription } from "../../../backend/modules/payments/services/patientPaymentMethodService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function mockStripe(
  subsByStatus: Record<string, Stripe.Subscription[]>,
): Stripe {
  return {
    subscriptions: {
      list: ({ status }: { status: string }) =>
        Promise.resolve({
          data: subsByStatus[status] ?? [],
        }),
    },
  } as unknown as Stripe;
}

Deno.test(
  "paymentMethodUsedByActiveSubscription is false with no subscriptions",
  testOpts,
  async () => {
    const stripe = mockStripe({});
    const used = await paymentMethodUsedByActiveSubscription(
      stripe,
      "cus_test",
      "pm_blocked",
    );
    assertEquals(used, false);
  },
);

Deno.test(
  "paymentMethodUsedByActiveSubscription is true when PM is subscription default",
  testOpts,
  async () => {
    const stripe = mockStripe({
      active: [
        {
          default_payment_method: "pm_blocked",
        } as Stripe.Subscription,
      ],
    });
    const used = await paymentMethodUsedByActiveSubscription(
      stripe,
      "cus_test",
      "pm_blocked",
    );
    assertEquals(used, true);
  },
);

Deno.test(
  "paymentMethodUsedByActiveSubscription is false for a different PM",
  testOpts,
  async () => {
    const stripe = mockStripe({
      active: [
        {
          default_payment_method: "pm_other",
        } as Stripe.Subscription,
      ],
    });
    const used = await paymentMethodUsedByActiveSubscription(
      stripe,
      "cus_test",
      "pm_blocked",
    );
    assertEquals(used, false);
  },
);
