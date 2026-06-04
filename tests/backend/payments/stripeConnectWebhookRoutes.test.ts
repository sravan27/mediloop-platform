/**
 * PR 11 — handler-level tests for POST /api/webhooks/stripe/connect.
 */

import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createStripeConnectWebhookHandler } from "../../../backend/modules/payments/routes/stripeConnectWebhook.ts";
import type { ConnectOnboardingService } from "../../../backend/modules/payments/services/connectOnboardingService.ts";
// deno-lint-ignore no-import-prefix
import Stripe from "https://esm.sh/stripe@14.21.0";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedResponse {
  status: number;
  body: unknown;
}

function fabricate(opts: {
  signature?: string | null;
  rawBody?: string;
} = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const headers = new Headers();
  if (opts.signature !== null) {
    headers.set("stripe-signature", opts.signature ?? "t=1,v1=abc");
  }

  const ctx = {
    state: {},
    request: {
      ip: "127.0.0.1",
      headers,
      body: () => ({
        value: Promise.resolve(opts.rawBody ?? '{"id":"evt_test"}'),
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
  } as unknown as Parameters<ReturnType<typeof createStripeConnectWebhookHandler>>[0];

  return { ctx, captured };
}

function fakeAccountUpdatedEvent(accountId: string): Stripe.Event {
  return {
    id: "evt_acct_updated",
    type: "account.updated",
    object: "event",
    api_version: "2023-10-16",
    created: 1715642400,
    data: {
      object: { id: accountId, object: "account" },
    },
    livemode: false,
    pending_webhooks: 0,
    request: { id: "req_x", idempotency_key: null },
  } as unknown as Stripe.Event;
}

function makeService(): {
  service: ConnectOnboardingService;
  syncCalls: string[];
} {
  const syncCalls: string[] = [];
  const service = {
    syncByStripeAccountId: (id: string) => {
      syncCalls.push(id);
      return Promise.resolve();
    },
  } as unknown as ConnectOnboardingService;
  return { service, syncCalls };
}

Deno.test({
  ...testOpts,
  name: "connect webhook — 400 when stripe-signature missing",
  async fn() {
    const handler = createStripeConnectWebhookHandler({
      verify: () => fakeAccountUpdatedEvent("acct_x"),
    });
    const { ctx, captured } = fabricate({ signature: null });
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
  },
});

Deno.test({
  ...testOpts,
  name: "connect webhook — 400 when signature verification fails",
  async fn() {
    const handler = createStripeConnectWebhookHandler({
      verify: () => {
        throw new Error("bad signature");
      },
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
    assertEquals(
      (captured.body as { error?: string }).error,
      "Webhook verification failed",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "connect webhook — account.updated syncs status",
  async fn() {
    const { service, syncCalls } = makeService();
    const handler = createStripeConnectWebhookHandler({
      service,
      verify: () => fakeAccountUpdatedEvent("acct_sync_me"),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    assertEquals(syncCalls, ["acct_sync_me"]);
    assertEquals(
      (captured.body as { type?: string }).type,
      "account.updated",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "connect webhook — non-account.updated events no-op safely",
  async fn() {
    const { service, syncCalls } = makeService();
    const handler = createStripeConnectWebhookHandler({
      service,
      verify: () =>
        ({
          ...fakeAccountUpdatedEvent("acct_x"),
          type: "payment_intent.succeeded",
        }) as Stripe.Event,
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    assertEquals(syncCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "connect webhook — unknown account id no-op safely (service handles)",
  async fn() {
    const service = {
      syncByStripeAccountId: () => Promise.resolve(),
    } as unknown as ConnectOnboardingService;
    const handler = createStripeConnectWebhookHandler({
      service,
      verify: () => fakeAccountUpdatedEvent("acct_unknown"),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
  },
});

Deno.test({
  ...testOpts,
  name: "connect webhook — sync failure still returns 200",
  async fn() {
    const service = {
      syncByStripeAccountId: () => Promise.reject(new Error("db down")),
    } as unknown as ConnectOnboardingService;
    const handler = createStripeConnectWebhookHandler({
      service,
      verify: () => fakeAccountUpdatedEvent("acct_err"),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
  },
});
