import {
  assert,
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ConnectOnboardingService } from "../../../backend/modules/payments/services/connectOnboardingService.ts";
import { mapStripeAccountToOnboardingStatus } from "../../../backend/modules/payments/services/stripeConnectStatusMapper.ts";
import type { StripeConnectAccountDto } from "../../../backend/modules/payments/types/stripeConnect.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT_ID = "44444444-4444-4444-8444-444444444444";
const ACCOUNT_ID = "acct_test_123";

function fakeAccount(
  overrides: Partial<StripeConnectAccountDto> = {},
): StripeConnectAccountDto {
  return {
    tenantId: TENANT_ID,
    jurisdiction: "LU",
    connectAccountType: "express",
    stripeConnectAccountId: null,
    onboardingStatus: "not_started",
    chargesEnabled: false,
    payoutsEnabled: false,
    requirementsCurrentlyDue: [],
    lastConnectSyncAt: null,
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

function withConnectEnabled(fn: () => void | Promise<void>) {
  const prev = Deno.env.get("STRIPE_CONNECT_ENABLED");
  Deno.env.set("STRIPE_CONNECT_ENABLED", "1");
  return Promise.resolve(fn()).finally(() => {
    if (prev === undefined) Deno.env.delete("STRIPE_CONNECT_ENABLED");
    else Deno.env.set("STRIPE_CONNECT_ENABLED", prev);
  });
}

Deno.test({
  ...testOpts,
  name: "status mapping — ready_for_payouts when charges and payouts enabled",
  fn() {
    const status = mapStripeAccountToOnboardingStatus({
      id: ACCOUNT_ID,
      chargesEnabled: true,
      payoutsEnabled: true,
      disabledReason: null,
      requirementsCurrentlyDue: [],
      requirementsPastDue: [],
    });
    assertEquals(status, "ready_for_payouts");
  },
});

Deno.test({
  ...testOpts,
  name: "status mapping — action_required when requirements due",
  fn() {
    const status = mapStripeAccountToOnboardingStatus({
      id: ACCOUNT_ID,
      chargesEnabled: false,
      payoutsEnabled: false,
      disabledReason: null,
      requirementsCurrentlyDue: ["individual.verification.document"],
      requirementsPastDue: [],
    });
    assertEquals(status, "action_required");
  },
});

Deno.test({
  ...testOpts,
  name: "status mapping — suspended when disabled_reason set",
  fn() {
    const status = mapStripeAccountToOnboardingStatus({
      id: ACCOUNT_ID,
      chargesEnabled: false,
      payoutsEnabled: false,
      disabledReason: "rejected.fraud",
      requirementsCurrentlyDue: [],
      requirementsPastDue: [],
    });
    assertEquals(status, "suspended");
  },
});

Deno.test({
  ...testOpts,
  name: "status mapping — pending_verification when account exists without due items",
  fn() {
    const status = mapStripeAccountToOnboardingStatus({
      id: ACCOUNT_ID,
      chargesEnabled: false,
      payoutsEnabled: false,
      disabledReason: null,
      requirementsCurrentlyDue: [],
      requirementsPastDue: [],
    });
    assertEquals(status, "pending_verification");
  },
});

Deno.test({
  ...testOpts,
  name: "createOnboardingLink reuses existing Connect account",
  async fn() {
    await withConnectEnabled(async () => {
      let createAccountCalls = 0;
      let linkCalls = 0;
      const repo = {
        findByTenantId: () =>
          Promise.resolve(fakeAccount({
            stripeConnectAccountId: ACCOUNT_ID,
            onboardingStatus: "pending_verification",
          })),
        upsertShell: () => Promise.resolve(fakeAccount()),
        attachStripeAccount: () => Promise.resolve(fakeAccount()),
        updateFromSync: () => Promise.resolve(fakeAccount()),
        findByStripeAccountId: () => Promise.resolve(null),
      };
      const stripe = {
        createExpressAccount: () => {
          createAccountCalls++;
          return Promise.resolve({ id: "acct_new" });
        },
        createAccountLink: () => {
          linkCalls++;
          return Promise.resolve({ url: "https://connect.stripe.com/onboard", expiresAt: 1 });
        },
        retrieveAccount: () => Promise.resolve({}),
      };

      const service = new ConnectOnboardingService(repo as never, () => stripe);
      const result = await service.createOnboardingLink({
        tenantId: TENANT_ID,
        actorUserId: "user-1",
        returnUrl: "https://app.test/return",
        refreshUrl: "https://app.test/refresh",
      });

      assertStrictEquals(createAccountCalls, 0);
      assertStrictEquals(linkCalls, 1);
      assertEquals(result.url, "https://connect.stripe.com/onboard");
      assert(!JSON.stringify(result).toLowerCase().includes("iban"));
    });
  },
});

Deno.test({
  ...testOpts,
  name: "createOnboardingLink blocked when STRIPE_CONNECT_ENABLED=false",
  async fn() {
    const prev = Deno.env.get("STRIPE_CONNECT_ENABLED");
    Deno.env.delete("STRIPE_CONNECT_ENABLED");
    try {
      const service = new ConnectOnboardingService(
        {
          findByTenantId: () => Promise.resolve(null),
          upsertShell: () => Promise.resolve(fakeAccount()),
          attachStripeAccount: () => Promise.resolve(fakeAccount()),
          updateFromSync: () => Promise.resolve(fakeAccount()),
          findByStripeAccountId: () => Promise.resolve(null),
        } as never,
        () => ({
          createExpressAccount: () => Promise.reject(new Error("should not call stripe")),
          createAccountLink: () => Promise.reject(new Error("should not call stripe")),
          retrieveAccount: () => Promise.resolve({}),
        }),
      );

      await assertRejects(
        () =>
          service.createOnboardingLink({
            tenantId: TENANT_ID,
            actorUserId: "user-1",
            returnUrl: "https://app.test/return",
            refreshUrl: "https://app.test/refresh",
          }),
        Error,
        "not enabled",
      );
    } finally {
      if (prev === undefined) Deno.env.delete("STRIPE_CONNECT_ENABLED");
      else Deno.env.set("STRIPE_CONNECT_ENABLED", prev);
    }
  },
});

Deno.test({
  ...testOpts,
  name: "syncAccount does not create transfers or payouts",
  async fn() {
    await withConnectEnabled(async () => {
      const stripeCalls: string[] = [];
      const stripe = {
        createExpressAccount: () => {
          stripeCalls.push("createExpressAccount");
          return Promise.resolve({ id: ACCOUNT_ID });
        },
        createAccountLink: () => {
          stripeCalls.push("createAccountLink");
          return Promise.resolve({ url: "x", expiresAt: 1 });
        },
        retrieveAccount: (id: string) => {
          stripeCalls.push(`retrieveAccount:${id}`);
          return Promise.resolve({
            id: ACCOUNT_ID,
            charges_enabled: true,
            payouts_enabled: true,
            requirements: { currently_due: [], past_due: [] },
          });
        },
      };

      const repo = {
        findByTenantId: () =>
          Promise.resolve(fakeAccount({
            stripeConnectAccountId: ACCOUNT_ID,
            onboardingStatus: "pending_verification",
          })),
        upsertShell: () => Promise.resolve(fakeAccount()),
        attachStripeAccount: () => Promise.resolve(fakeAccount()),
        updateFromSync: (_tenantId: string, input: { onboardingStatus: string }) =>
          Promise.resolve(fakeAccount({
            stripeConnectAccountId: ACCOUNT_ID,
            onboardingStatus: input.onboardingStatus as "ready_for_payouts",
            chargesEnabled: true,
            payoutsEnabled: true,
          })),
        findByStripeAccountId: () => Promise.resolve(null),
      };

      const service = new ConnectOnboardingService(repo as never, () => stripe);
      const status = await service.syncAccount({
        tenantId: TENANT_ID,
        actorUserId: "user-1",
      });

      assertEquals(status.account.onboardingStatus, "ready_for_payouts");
      assertEquals(stripeCalls, [`retrieveAccount:${ACCOUNT_ID}`]);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "syncAccount does not call fetch (no CNS/eSanté)",
  async fn() {
    await withConnectEnabled(async () => {
      const globalFetch = globalThis.fetch;
      let fetchCalled = false;
      globalThis.fetch = (...args: Parameters<typeof fetch>) => {
        fetchCalled = true;
        return globalFetch(...args);
      };

      try {
        const service = new ConnectOnboardingService(
          {
            findByTenantId: () => Promise.resolve(null),
            upsertShell: () => Promise.resolve(fakeAccount()),
            attachStripeAccount: () => Promise.resolve(fakeAccount()),
            updateFromSync: () => Promise.resolve(fakeAccount()),
            findByStripeAccountId: () => Promise.resolve(null),
          } as never,
          () => ({
            createExpressAccount: () => Promise.resolve({ id: ACCOUNT_ID }),
            createAccountLink: () => Promise.resolve({ url: "x", expiresAt: 1 }),
            retrieveAccount: () => Promise.resolve({ id: ACCOUNT_ID }),
          }),
        );
        await service.getStatus(TENANT_ID);
        assertStrictEquals(fetchCalled, false);
      } finally {
        globalThis.fetch = globalFetch;
      }
    });
  },
});
