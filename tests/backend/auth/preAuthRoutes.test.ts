/**
 * Auth routing — pre-auth paths bypass JWT but keep route-level verifiers.
 *
 *   - Stripe webhooks: no Bearer; invalid/missing signature → 400
 *   - Delivery scan: no Bearer; missing provider key → 401
 *   - Protected pharmacy stock: no Bearer → 401 from authMiddleware
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  authMiddleware,
  isPreAuthExactPath,
} from "../../../backend/modules/auth/middleware/authMiddleware.ts";
import { createStripeConnectWebhookHandler } from "../../../backend/modules/payments/routes/stripeConnectWebhook.ts";
import { stripeSubscriptionWebhookHandler } from "../../../backend/modules/payments/routes/webhooks.ts";
import { createStripeOrderWebhookHandler } from "../../../backend/modules/prescriptions/routes/stripeOrderWebhook.ts";
import { createDeliveryScanHandler } from "../../../backend/modules/prescriptions/routes/deliveryScan.ts";
import { listStockHandler } from "../../../backend/modules/prescriptions/routes/pharmacyStock.ts";
import type { ConnectOnboardingService } from "../../../backend/modules/payments/services/connectOnboardingService.ts";
import type { PaymentWebhookService } from "../../../backend/modules/prescriptions/services/paymentWebhookService.ts";
import type { DeliveryScanService } from "../../../backend/modules/prescriptions/services/deliveryScanService.ts";
import type { DeliveryProviderRepository } from "../../../backend/modules/prescriptions/repositories/deliveryProviderRepository.ts";
import type { PharmacyStockService } from "../../../backend/modules/prescriptions/services/pharmacyStockService.ts";
// deno-lint-ignore no-import-prefix
import type Stripe from "https://esm.sh/stripe@14.21.0";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function fabricateCtx(
  pathname: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    rawBody?: string;
  } = {},
) {
  const captured = { status: 0, body: null as unknown };
  const headers = new Headers(init.headers ?? {});
  const url = new URL(`http://test.local${pathname}`);

  const ctx = {
    state: {} as Record<string, unknown>,
    params: {} as Record<string, string>,
    request: {
      method: init.method ?? "POST",
      ip: "127.0.0.1",
      headers,
      url,
      body: (_args: { type: string }) => ({
        value: init.rawBody !== undefined
          ? Promise.resolve(init.rawBody)
          : Promise.resolve("{}"),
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
      get type() {
        return undefined;
      },
      set type(_v: string | undefined) {
        /* noop */
      },
    },
  };

  return { ctx, captured };
}

Deno.test(
  "isPreAuthExactPath lists webhook and delivery scan paths",
  testOpts,
  () => {
    assertEquals(isPreAuthExactPath("/api/webhooks/stripe"), true);
    assertEquals(isPreAuthExactPath("/api/webhooks/stripe/orders"), true);
    assertEquals(isPreAuthExactPath("/api/webhooks/stripe/connect"), true);
    assertEquals(isPreAuthExactPath("/api/delivery/scan"), true);
    assertEquals(isPreAuthExactPath("/api/pharmacy/stock"), false);
  },
);

Deno.test(
  "authMiddleware allows pre-auth paths without Bearer",
  testOpts,
  async () => {
    for (
      const path of [
        "/api/webhooks/stripe",
        "/api/webhooks/stripe/orders",
        "/api/webhooks/stripe/connect",
        "/api/delivery/scan",
      ]
    ) {
      let continued = false;
      const { ctx } = fabricateCtx(path);
      await authMiddleware(ctx as never, async () => {
        continued = true;
      });
      assertEquals(continued, true, path);
      assertEquals(ctx.response.status, 0);
    }
  },
);

Deno.test(
  "authMiddleware blocks protected route without Bearer",
  testOpts,
  async () => {
    let continued = false;
    const { ctx, captured } = fabricateCtx("/api/pharmacy/stock", {
      method: "GET",
    });
    await authMiddleware(ctx as never, async () => {
      continued = true;
    });
    assertEquals(continued, false);
    assertEquals(captured.status, 401);
  },
);

Deno.test(
  "stripe orders webhook: no JWT, missing signature returns 400",
  testOpts,
  async () => {
    const handler = createStripeOrderWebhookHandler({
      verifier: () => {
        throw new Error("should not verify without signature");
      },
      service: {
        handleEvent: () => Promise.resolve({ kind: "processed" }),
      } as unknown as PaymentWebhookService,
    });

    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe/orders", {
      rawBody: '{"id":"evt_x"}',
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Missing stripe-signature header");
  },
);

Deno.test(
  "stripe orders webhook: no JWT, invalid signature returns 400",
  testOpts,
  async () => {
    const verifier: (
      _raw: string,
      _sig: string,
    ) => Stripe.Event = () => {
      throw new Error("bad signature");
    };
    const handler = createStripeOrderWebhookHandler({
      verifier,
      service: {
        handleEvent: () => Promise.resolve({ kind: "processed" }),
      } as unknown as PaymentWebhookService,
    });

    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe/orders", {
      headers: { "stripe-signature": "t=1,v1=bad" },
      rawBody: '{"id":"evt_x"}',
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Webhook verification failed");
    assertEquals(typeof (body as { message?: string }).message, "string");
  },
);

Deno.test(
  "connect stripe webhook: no JWT, missing signature returns 400",
  testOpts,
  async () => {
    const handler = createStripeConnectWebhookHandler({
      verify: () => {
        throw new Error("should not verify without signature");
      },
      service: {
        syncByStripeAccountId: () =>
          Promise.reject(new Error("should not sync without signature")),
      } as unknown as ConnectOnboardingService,
    });

    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe/connect", {
      rawBody: '{"id":"evt_connect"}',
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Missing stripe-signature header");
  },
);

Deno.test(
  "connect stripe webhook: no JWT, invalid signature returns 400",
  testOpts,
  async () => {
    const handler = createStripeConnectWebhookHandler({
      verify: () => {
        throw new Error("bad signature");
      },
      service: {
        syncByStripeAccountId: () =>
          Promise.reject(new Error("should not sync with invalid signature")),
      } as unknown as ConnectOnboardingService,
    });

    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe/connect", {
      headers: { "stripe-signature": "t=1,v1=bad" },
      rawBody: '{"id":"evt_connect"}',
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Webhook verification failed");
  },
);

Deno.test(
  "delivery scan: no JWT, missing provider key returns 401",
  testOpts,
  async () => {
    const providerRepo = {
      verifyApiKey: () => Promise.resolve(null),
    } as unknown as DeliveryProviderRepository;
    const handler = createDeliveryScanHandler({
      providerRepo,
      service: {
        handleScan: () => Promise.reject(new Error("should not reach scan")),
      } as unknown as DeliveryScanService,
    });

    const { ctx, captured } = fabricateCtx("/api/delivery/scan", {
      headers: { "content-type": "application/json" },
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 401);
    const body = captured.body as { code?: string };
    assertEquals(body.code, "invalid_provider_key");
  },
);

Deno.test(
  "protected listStock still requires JWT after authMiddleware",
  testOpts,
  async () => {
    const service = {
      list: () => Promise.resolve({ items: [] }),
    } as unknown as PharmacyStockService;
    const handler = listStockHandler(service);

    const { ctx, captured } = fabricateCtx("/api/pharmacy/stock", {
      method: "GET",
    });

    await authMiddleware(ctx as never, async () => {
      await handler(ctx as never);
    });

    assertEquals(captured.status, 401);
  },
);

Deno.test(
  "subscription stripe webhook: no JWT, missing signature returns 400",
  testOpts,
  async () => {
    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe", {
      rawBody: "{}",
    });

    await authMiddleware(ctx as never, async () => {
      await stripeSubscriptionWebhookHandler(ctx as never);
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Missing stripe-signature header");
  },
);

Deno.test(
  "subscription stripe webhook: no JWT, invalid signature returns 400",
  testOpts,
  async () => {
    const { ctx, captured } = fabricateCtx("/api/webhooks/stripe", {
      headers: { "stripe-signature": "t=1,v1=bad" },
      rawBody: '{"id":"evt_sub"}',
    });

    await authMiddleware(ctx as never, async () => {
      await stripeSubscriptionWebhookHandler(ctx as never, {
        constructWebhookEvent: () => {
          throw new Error("Webhook verification failed");
        },
      });
    });

    assertEquals(captured.status, 400);
    const body = captured.body as { error?: string };
    assertEquals(body.error, "Webhook verification failed");
  },
);
