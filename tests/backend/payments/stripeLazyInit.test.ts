import { assertStrictEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { _resetConnectOnboardingServiceForTests } from "../../../backend/modules/payments/services/connectOnboardingServiceFactory.ts";
import { _resetConnectStripeClientForTests } from "../../../backend/modules/payments/services/stripeConnectClient.ts";
import { _resetStripeSdkForTests } from "../../../backend/modules/payments/services/stripeSdkClient.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  ...testOpts,
  name: "payment modules import without STRIPE_SECRET_KEY at load time",
  async fn() {
    const prevKey = Deno.env.get("STRIPE_SECRET_KEY");
    Deno.env.delete("STRIPE_SECRET_KEY");
    _resetStripeSdkForTests();
    _resetConnectStripeClientForTests();
    _resetConnectOnboardingServiceForTests();

    try {
      await import("../../../backend/modules/payments/services/stripeService.ts");
      await import("../../../backend/modules/payments/services/connectOnboardingServiceFactory.ts");
      await import("../../../backend/modules/payments/routes/stripeConnectBilling.ts");
      await import("../../../backend/modules/payments/routes/stripeConnectWebhook.ts");
      assertStrictEquals(true, true);
    } finally {
      if (prevKey === undefined) Deno.env.delete("STRIPE_SECRET_KEY");
      else Deno.env.set("STRIPE_SECRET_KEY", prevKey);
      _resetStripeSdkForTests();
      _resetConnectStripeClientForTests();
      _resetConnectOnboardingServiceForTests();
    }
  },
});
