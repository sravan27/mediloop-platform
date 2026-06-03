import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertManualAdminVerifyAllowed,
  assertProductionLinkedVerificationSource,
  isManualAdminVerifyAllowed,
  NationalBillingVerificationGuardError,
  NATIONAL_VERIFICATION_SOURCE,
} from "../../../backend/modules/integrations/national-billing/services/nationalBillingVerificationGuard.ts";
import {
  getForbiddenNationalBillingPhrases,
  getNationalBillingLabel,
} from "../../../apps/dashboard/src/lib/nationalBillingCopy.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

type EnvSnapshot = Record<string, string | undefined>;

function withEnv(
  overrides: EnvSnapshot,
  fn: () => void | Promise<void>,
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const key of Object.keys(overrides)) {
    previous.set(key, Deno.env.get(key));
    const value = overrides[key];
    if (value === undefined) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  return Promise.resolve(fn()).finally(() => {
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  });
}

Deno.test(
  "manual admin verify allowed in development when flag set",
  testOpts,
  () =>
    withEnv(
      {
        NODE_ENV: "development",
        NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED: "1",
      },
      () => {
        assertEquals(isManualAdminVerifyAllowed(), true);
        assertManualAdminVerifyAllowed();
      },
    ),
);

Deno.test(
  "manual admin verify blocked in production even with flag",
  testOpts,
  () =>
    withEnv(
      {
        NODE_ENV: "production",
        NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED: "1",
      },
      () => {
        assertEquals(isManualAdminVerifyAllowed(), false);
        assertRejects(
          async () => {
            assertManualAdminVerifyAllowed();
          },
          NationalBillingVerificationGuardError,
        );
      },
    ),
);

Deno.test(
  "manual admin verify blocked in test without flag",
  testOpts,
  () =>
    withEnv(
      {
        NODE_ENV: "test",
        NATIONAL_BILLING_MANUAL_VERIFY_ALLOWED: undefined,
      },
      () => {
        assertEquals(isManualAdminVerifyAllowed(), false);
      },
    ),
);

Deno.test(
  "production rejects linked status with manual_admin verification source",
  testOpts,
  () =>
    withEnv({ NODE_ENV: "production" }, async () => {
      await assertRejects(
        async () => {
          assertProductionLinkedVerificationSource(
            NATIONAL_VERIFICATION_SOURCE.MANUAL_ADMIN,
          );
        },
        NationalBillingVerificationGuardError,
        undefined,
        "Production cannot set national_link_status=linked",
      );
    }),
);

Deno.test(
  "production allows linked status with cns_registry_api",
  testOpts,
  () =>
    withEnv({ NODE_ENV: "production" }, () => {
      assertProductionLinkedVerificationSource(
        NATIONAL_VERIFICATION_SOURCE.CNS_REGISTRY_API,
      );
    }),
);

Deno.test(
  "national billing copy avoids Connected to CNS",
  testOpts,
  () => {
    const forbidden = getForbiddenNationalBillingPhrases();
    assertEquals(forbidden.includes("Connected to CNS"), true);
    assertEquals(getNationalBillingLabel("linked"), "CNS profile linked");
    assertEquals(
      getNationalBillingLabel("linked").includes("Connected to CNS"),
      false,
    );
  },
);
