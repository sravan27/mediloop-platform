/**
 * PR-9 — handler-level tests for POST /api/webhooks/stripe/marketplace.
 */

import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createMarketplaceStripeWebhookHandler } from "../../../backend/modules/marketplace/routes/marketplaceStripeWebhook.ts";
import type { MarketplacePaymentWebhookService } from "../../../backend/modules/marketplace/services/marketplacePaymentWebhookService.ts";
import type {
  PaymentWebhookInput,
  WebhookProcessingOutcome,
} from "../../../backend/modules/prescriptions/types/index.ts";
// deno-lint-ignore no-import-prefix
import Stripe from "https://esm.sh/stripe@14.21.0";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface CapturedResponse {
  status: number;
  body: unknown;
}

interface CtxOpts {
  signature?: string | null;
  rawBody?: string;
  bodyThrows?: boolean;
}

function fabricate(opts: CtxOpts = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const headers = new Headers();
  if (opts.signature !== null) {
    headers.set("stripe-signature", opts.signature ?? "t=1,v1=abc");
  }

  const url = new URL("http://test.local/api/webhooks/stripe/marketplace");

  const ctx = {
    state: {},
    params: {},
    request: {
      ip: "127.0.0.1",
      headers,
      url,
      body: (_args: unknown) => ({
        value: opts.bodyThrows
          ? Promise.reject(new Error("body read failed"))
          : Promise.resolve(opts.rawBody ?? '{"id":"evt_test_x"}'),
      }),
    },
    response: {
      headers: new Headers(),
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
  } as unknown as Parameters<ReturnType<typeof createMarketplaceStripeWebhookHandler>>[0];

  return { ctx, captured };
}

function makeService(
  outcome: WebhookProcessingOutcome | (() => Promise<WebhookProcessingOutcome>) | Error,
): { service: MarketplacePaymentWebhookService; calls: PaymentWebhookInput[] } {
  const calls: PaymentWebhookInput[] = [];
  const service = {
    handleEvent: (input: PaymentWebhookInput) => {
      calls.push(input);
      if (outcome instanceof Error) return Promise.reject(outcome);
      if (typeof outcome === "function") return outcome();
      return Promise.resolve(outcome);
    },
  } as unknown as MarketplacePaymentWebhookService;
  return { service, calls };
}

function fakeStripeEvent(
  overrides: Partial<Stripe.Event> & { id: string; type: string },
): Stripe.Event {
  return {
    id: overrides.id,
    type: overrides.type,
    object: "event",
    api_version: "2023-10-16",
    created: 1715642400,
    data: {
      object: {
        id: "cs_test_marketplace",
        metadata: { marketplace_order_id: "order-1" },
        amount_total: 1999,
        currency: "eur",
        payment_intent: "pi_test_1",
      },
      ...(overrides.data ?? {}),
    },
    livemode: false,
    pending_webhooks: 0,
    request: { id: "req_x", idempotency_key: null },
    ...overrides,
  } as unknown as Stripe.Event;
}

Deno.test({
  ...testOpts,
  name: "marketplace webhook — missing stripe-signature header -> 400",
  async fn() {
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "x", type: "x" }),
    });
    const { ctx, captured } = fabricate({ signature: null });
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertStrictEquals(body.error, "Missing stripe-signature header");
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — signature verifier throws -> 400",
  async fn() {
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () => {
        throw new Error("bad signature");
      },
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertStrictEquals(body.error, "Webhook verification failed");
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — processed -> 200 received",
  async fn() {
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () =>
        fakeStripeEvent({
          id: "evt_ok",
          type: "checkout.session.completed",
        }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { received: boolean; outcome: WebhookProcessingOutcome };
    assert(body.received);
    assertEquals(body.outcome.outcome, "processed");
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — duplicate -> 200 received",
  async fn() {
    const { service } = makeService({ outcome: "duplicate", eventId: "evt_dup" });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "evt_dup", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { outcome: WebhookProcessingOutcome };
    assertEquals(body.outcome.outcome, "duplicate");
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — domain failed still -> 200 (Stripe stops retrying)",
  async fn() {
    const { service } = makeService({
      outcome: "failed",
      eventId: "evt_bad",
      error: "payment_amount_mismatch",
    });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "evt_bad", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { outcome: WebhookProcessingOutcome };
    assertEquals(body.outcome.outcome, "failed");
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — service throws -> 500",
  async fn() {
    const { service } = makeService(new Error("db down"));
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "evt_x", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 500);
  },
});

Deno.test({
  ...testOpts,
  name: "marketplace webhook — rawBody forwarded verbatim to verifier",
  async fn() {
    const rawBody = '{"id":"evt_raw","type":"checkout.session.completed"}';
    let observedBody = "";
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createMarketplaceStripeWebhookHandler({
      service,
      verifier: (body) => {
        observedBody = body;
        return fakeStripeEvent({ id: "evt_raw", type: "checkout.session.completed" });
      },
    });
    const { ctx } = fabricate({ rawBody });
    await handler(ctx);
    assertStrictEquals(observedBody, rawBody);
  },
});
