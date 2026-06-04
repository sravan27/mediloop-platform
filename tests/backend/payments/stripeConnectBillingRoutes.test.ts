import { assertEquals, assertStrictEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  connectOnboardingLinkHandler,
  connectStatusHandler,
  connectSyncHandler,
  resolveConnectRouteAccess,
} from "../../../backend/modules/payments/routes/stripeConnectBilling.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const TENANT_A = "44444444-4444-4444-8444-444444444444";
const TENANT_B = "55555555-5555-4555-8555-555555555555";
const MEMBERSHIP = "66666666-6666-4666-8666-666666666666";

function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?: { tenantId: string; membershipId: string; tenantRole: string } | null;
  body?: Record<string, unknown>;
  url?: string;
} = {}) {
  const captured = { status: 0, body: null as unknown };
  const url = new URL(opts.url ?? "http://test.local/api/billing/connect/onboarding-link");

  const state: Record<string, unknown> = {};
  if (opts.user !== null) {
    state.user = opts.user ?? { id: "owner-1", role: "pharmacy_owner" };
  }
  if (opts.activeContext) {
    state.activeContext = opts.activeContext;
  }

  const ctx = {
    state,
    request: {
      url: url.toString(),
      ip: "127.0.0.1",
      headers: new Headers(),
      body: (bodyOpts?: { type?: string }) => ({
        value: Promise.resolve(opts.body ?? {}),
      }),
    },
    response: {
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
    },
  };

  return { ctx: ctx as unknown as Context, captured };
}

const fakeStatus = {
  account: {
    tenantId: TENANT_A,
    jurisdiction: "LU",
    connectAccountType: "express",
    stripeConnectAccountId: "acct_test",
    onboardingStatus: "pending_verification",
    chargesEnabled: false,
    payoutsEnabled: false,
    requirementsCurrentlyDue: [],
    lastConnectSyncAt: null,
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  },
  statusLabel: "Pending verification",
  connectEnabled: true,
};

const readOnlyService = {
  assertConnectManagerRole: () => {},
  getStatus: async () => fakeStatus,
  createOnboardingLink: async () => ({
    url: "https://connect.stripe.com/setup",
    expiresAt: 123,
    account: fakeStatus.account,
  }),
  syncAccount: async () => fakeStatus,
  syncByStripeAccountId: async () => {},
};

Deno.test({
  ...testOpts,
  name: "resolveConnectRouteAccess — patient denied",
  fn() {
    const { ctx } = fabricate({
      user: { id: "p1", role: "patient" },
      activeContext: {
        tenantId: TENANT_A,
        membershipId: MEMBERSHIP,
        tenantRole: "patient",
      },
    });
    assertEquals(resolveConnectRouteAccess(ctx), null);
  },
});

Deno.test({
  ...testOpts,
  name: "resolveConnectRouteAccess — pharmacy owner with workspace allowed",
  fn() {
    const { ctx } = fabricate({
      user: { id: "o1", role: "pharmacy_owner" },
      activeContext: {
        tenantId: TENANT_A,
        membershipId: MEMBERSHIP,
        tenantRole: "pharmacy_owner",
      },
    });
    const access = resolveConnectRouteAccess(ctx);
    assertEquals(access?.tenantId, TENANT_A);
    assertEquals(access?.scope, "tenant");
  },
});

Deno.test({
  ...testOpts,
  name: "connect onboarding-link — rejects IBAN in request body",
  async fn() {
    const { ctx, captured } = fabricate({
      activeContext: {
        tenantId: TENANT_A,
        membershipId: MEMBERSHIP,
        tenantRole: "pharmacy_owner",
      },
      body: {
        returnUrl: "https://app.test/return",
        iban: "LU280019400644750000",
      },
    });

    await connectOnboardingLinkHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 400);
    assertEquals(
      (captured.body as { code?: string }).code,
      "bank_fields_rejected",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "connect status — cross-tenant query denied for pharmacy user",
  async fn() {
    const { ctx, captured } = fabricate({
      user: { id: "o1", role: "pharmacist" },
      activeContext: {
        tenantId: TENANT_A,
        membershipId: MEMBERSHIP,
        tenantRole: "pharmacist",
      },
      url: `http://test.local/api/billing/connect/status?tenantId=${TENANT_B}`,
    });

    await connectStatusHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "connect status response contains no IBAN fields",
  async fn() {
    const { ctx, captured } = fabricate({
      activeContext: {
        tenantId: TENANT_A,
        membershipId: MEMBERSHIP,
        tenantRole: "doctor_owner",
      },
      url: "http://test.local/api/billing/connect/status",
    });

    await connectStatusHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 200);
    const serialized = JSON.stringify(captured.body).toLowerCase();
    assertEquals(serialized.includes("iban"), false);
    assertEquals(serialized.includes("account_number"), false);
  },
});

Deno.test({
  ...testOpts,
  name: "connectStatusHandler — patient denied",
  async fn() {
    const { ctx, captured } = fabricate({
      user: { id: "p1", role: "patient" },
    });
    await connectStatusHandler(readOnlyService as never)(ctx);
    assertStrictEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "connect sync — 503 when STRIPE_CONNECT_ENABLED=false",
  async fn() {
    const prev = Deno.env.get("STRIPE_CONNECT_ENABLED");
    Deno.env.delete("STRIPE_CONNECT_ENABLED");
    try {
      const { ctx, captured } = fabricate({
        activeContext: {
          tenantId: TENANT_A,
          membershipId: MEMBERSHIP,
          tenantRole: "pharmacy_owner",
        },
        url: "http://test.local/api/billing/connect/sync",
      });

      await connectSyncHandler()(ctx);
      assertStrictEquals(captured.status, 503);
      assertEquals(
        (captured.body as { code?: string }).code,
        "stripe_connect_disabled",
      );
    } finally {
      if (prev === undefined) Deno.env.delete("STRIPE_CONNECT_ENABLED");
      else Deno.env.set("STRIPE_CONNECT_ENABLED", prev);
    }
  },
});
