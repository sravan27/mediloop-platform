/**
 * Phase 2 PR 6b — handler-level tests for POST /api/webhooks/stripe/orders.
 *
 * No HTTP server. Fabricated Oak context calls the handler directly;
 * both the signature verifier and PaymentWebhookService are doubled.
 *
 * Coverage:
 *   - 400 when stripe-signature header is missing
 *   - 400 when signature verifier throws
 *   - 200 + body `{ received: true, outcome }` on processed
 *   - 200 + body `{ received: true, outcome }` on duplicate
 *   - 200 + body `{ received: true, outcome }` on ignored (unhandled type)
 *   - 200 + body `{ received: true, outcome }` on failed (so Stripe stops retrying)
 *   - 500 when service.handleEvent throws (so Stripe DOES retry — that's a server bug)
 *   - rawBody is forwarded to verifier verbatim
 *   - event passed to service includes eventId, eventType, rawEvent, object
 */

import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createStripeOrderWebhookHandler } from "../../../backend/modules/prescriptions/routes/stripeOrderWebhook.ts";
import type { PaymentWebhookService } from "../../../backend/modules/prescriptions/services/paymentWebhookService.ts";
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
  /** Throw when reading the body. */
  bodyThrows?: boolean;
}
function fabricate(opts: CtxOpts = {}) {
  const captured: CapturedResponse = { status: 0, body: null };
  const headers = new Headers();
  if (opts.signature !== null) {
    headers.set("stripe-signature", opts.signature ?? "t=1,v1=abc");
  }

  const url = new URL("http://test.local/api/webhooks/stripe/orders");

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
      get status() { return captured.status; },
      set status(v: number) { captured.status = v; },
      get body() { return captured.body; },
      set body(v: unknown) { captured.body = v; },
    },
  } as unknown as Parameters<ReturnType<typeof createStripeOrderWebhookHandler>>[0];

  return { ctx, captured };
}

function makeService(
  outcome: WebhookProcessingOutcome | (() => Promise<WebhookProcessingOutcome>) | Error,
): { service: PaymentWebhookService; calls: PaymentWebhookInput[] } {
  const calls: PaymentWebhookInput[] = [];
  const service = {
    handleEvent: (input: PaymentWebhookInput) => {
      calls.push(input);
      if (outcome instanceof Error) return Promise.reject(outcome);
      if (typeof outcome === "function") return outcome();
      return Promise.resolve(outcome);
    },
  } as unknown as PaymentWebhookService;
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
      object: { id: "cs_test_x", metadata: { order_id: "order-1" } },
      ...(overrides.data ?? {}),
    },
    livemode: false,
    pending_webhooks: 0,
    request: { id: "req_x", idempotency_key: null },
    ...overrides,
  } as unknown as Stripe.Event;
}

// ===========================================================================
// 400 paths
// ===========================================================================

Deno.test({
  ...testOpts,
  name: "missing stripe-signature header -> 400",
  async fn() {
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createStripeOrderWebhookHandler({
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
  name: "body read throws -> 400 (Stripe will retry once raw-body issue is fixed)",
  async fn() {
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "x", type: "x" }),
    });
    const { ctx, captured } = fabricate({ bodyThrows: true });
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertStrictEquals(body.error, "Could not read request body");
  },
});

Deno.test({
  ...testOpts,
  name: "signature verification fails -> 400 with verification-failed error",
  async fn() {
    const { service, calls } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const verifier = () => {
      throw new Error("No signatures found matching the expected signature");
    };
    const handler = createStripeOrderWebhookHandler({ service, verifier });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 400);
    const body = captured.body as { error: string; message: string };
    assertStrictEquals(body.error, "Webhook verification failed");
    assert(body.message.includes("No signatures found"));
    // Service must NOT be called on a bad signature.
    assertStrictEquals(calls.length, 0);
  },
});

// ===========================================================================
// 200 paths — outcome mapping
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "valid signature + processed outcome -> 200 with `{ received: true, outcome }`",
  async fn() {
    const event = fakeStripeEvent({
      id: "evt_x",
      type: "checkout.session.completed",
    });
    const { service, calls } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () => event,
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { received: true; outcome: { outcome: string } };
    assertStrictEquals(body.received, true);
    assertStrictEquals(body.outcome.outcome, "processed");

    // Service received the converted input.
    assertStrictEquals(calls.length, 1);
    assertStrictEquals(calls[0].eventId, "evt_x");
    assertStrictEquals(calls[0].eventType, "checkout.session.completed");
    // rawEvent passes through the entire Stripe.Event.
    assertStrictEquals(
      (calls[0].rawEvent as { id: string }).id,
      "evt_x",
    );
    // object is event.data.object directly.
    assertStrictEquals(
      (calls[0].object as { id: string }).id,
      "cs_test_x",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "duplicate outcome -> 200 (Stripe stops retrying)",
  async fn() {
    const { service } = makeService({ outcome: "duplicate", eventId: "evt_x" });
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () =>
        fakeStripeEvent({ id: "evt_x", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { outcome: { outcome: string; eventId: string } };
    assertStrictEquals(body.outcome.outcome, "duplicate");
    assertStrictEquals(body.outcome.eventId, "evt_x");
  },
});

Deno.test({
  ...testOpts,
  name: "ignored outcome -> 200 (Stripe stops retrying)",
  async fn() {
    const { service } = makeService({
      outcome: "ignored",
      eventType: "invoice.created",
      reason: "not_handled_in_pr_6b",
    });
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () => fakeStripeEvent({ id: "evt_x", type: "invoice.created" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { outcome: { outcome: string } };
    assertStrictEquals(body.outcome.outcome, "ignored");
  },
});

Deno.test({
  ...testOpts,
  name:
    "failed outcome -> 200 (ledger has the failure; retrying via Stripe would just re-hit broken handler)",
  async fn() {
    const { service } = makeService({
      outcome: "failed",
      eventId: "evt_x",
      error: "simulated DB failure",
    });
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () =>
        fakeStripeEvent({ id: "evt_x", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 200);
    const body = captured.body as { outcome: { outcome: string; error: string } };
    assertStrictEquals(body.outcome.outcome, "failed");
    assertStrictEquals(body.outcome.error, "simulated DB failure");
  },
});

// ===========================================================================
// 500 path — programmer error
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "service.handleEvent THROWS (programmer error, not a domain failure) -> 500 (Stripe retries)",
  async fn() {
    const { service } = makeService(new TypeError("oops"));
    const handler = createStripeOrderWebhookHandler({
      service,
      verifier: () =>
        fakeStripeEvent({ id: "evt_x", type: "checkout.session.completed" }),
    });
    const { ctx, captured } = fabricate();
    await handler(ctx);
    assertStrictEquals(captured.status, 500);
    const body = captured.body as { error: string; eventId: string };
    assertStrictEquals(body.error, "Internal server error");
    assertStrictEquals(body.eventId, "evt_x");
  },
});

// ===========================================================================
// Raw-body fidelity
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "verifier receives raw body and signature verbatim (no JSON parse first)",
  async fn() {
    const observedBody: { value: string } = { value: "" };
    const observedSig: { value: string } = { value: "" };
    const verifier = (rawBody: string, signature: string) => {
      observedBody.value = rawBody;
      observedSig.value = signature;
      return fakeStripeEvent({ id: "evt_x", type: "checkout.session.completed" });
    };
    const { service } = makeService({
      outcome: "processed",
      orderId: "order-1",
      transition: "marked_paid",
    });
    const handler = createStripeOrderWebhookHandler({ service, verifier });

    // Deliberately invalid JSON to prove we never parse before
    // signing. Stripe accepts any payload as long as the HMAC is
    // valid; we must do the same.
    const rawBody = '{"id":"evt_x","type":"x", trailing garbage}';
    const { ctx } = fabricate({
      rawBody,
      signature: "t=1715642400,v1=deadbeef",
    });
    await handler(ctx);
    assertStrictEquals(observedBody.value, rawBody);
    assertStrictEquals(observedSig.value, "t=1715642400,v1=deadbeef");
  },
});
