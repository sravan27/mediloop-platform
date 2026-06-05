import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isMarketplaceSubscriptionSweepEnabled } from "../../../backend/modules/marketplace/config/marketplaceSubscriptionSweepConfig.ts";

function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => void,
): void {
  const snapshot = Deno.env.toObject();
  try {
    for (const key of Object.keys(Deno.env.toObject())) {
      if (!(key in overrides) && !(key in snapshot)) Deno.env.delete(key);
    }
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
    fn();
  } finally {
    for (const key of Object.keys(Deno.env.toObject())) {
      if (!(key in snapshot)) Deno.env.delete(key);
    }
    for (const [key, value] of Object.entries(snapshot)) {
      Deno.env.set(key, value);
    }
  }
}

Deno.test("subscription sweep disabled when MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED=1", () => {
  withEnv(
    {
      MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED: "1",
      DENO_ENV: undefined,
      NODE_ENV: undefined,
      ENVIRONMENT: undefined,
    },
    () => {
      assertEquals(isMarketplaceSubscriptionSweepEnabled(), false);
    },
  );
});

Deno.test("subscription sweep disabled when DENO_ENV=test", () => {
  withEnv(
    {
      MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED: undefined,
      DENO_ENV: "test",
      NODE_ENV: undefined,
      ENVIRONMENT: undefined,
    },
    () => {
      assertEquals(isMarketplaceSubscriptionSweepEnabled(), false);
    },
  );
});

Deno.test("subscription sweep disabled in preview NODE_ENV", () => {
  withEnv(
    {
      MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED: undefined,
      DENO_ENV: undefined,
      NODE_ENV: "preview",
      ENVIRONMENT: undefined,
    },
    () => {
      assertEquals(isMarketplaceSubscriptionSweepEnabled(), false);
    },
  );
});

Deno.test("subscription sweep enabled in production when not opted out", () => {
  withEnv(
    {
      MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED: undefined,
      DENO_ENV: undefined,
      NODE_ENV: "production",
      ENVIRONMENT: undefined,
    },
    () => {
      assertEquals(isMarketplaceSubscriptionSweepEnabled(), true);
    },
  );
});
