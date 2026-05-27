/**
 * Phase 2 PR 8 — route-level tests for the public delivery-scan endpoint.
 *
 * The interesting code paths are auth and body parsing — the
 * scan-business behaviour itself is already covered by
 * `deliveryScanService.test.ts`. Tests here focus on:
 *
 *   - missing x-delivery-provider-key      -> 401 invalid_provider_key
 *   - wrong x-delivery-provider-key        -> 401 invalid_provider_key
 *   - valid key, service throws conflict   -> 4xx with code propagated
 *   - valid key, service returns success   -> 200 with minimal body
 *
 * We construct a fake Oak context (because spinning up the full
 * application would drag in the entire DB layer) and exercise the
 * handler returned by `createDeliveryScanHandler`.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createDeliveryScanHandler } from "../../../backend/modules/prescriptions/routes/deliveryScan.ts";
import type { DeliveryScanService } from "../../../backend/modules/prescriptions/services/deliveryScanService.ts";
import type { DeliveryProviderRepository } from "../../../backend/modules/prescriptions/repositories/deliveryProviderRepository.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { DeliveryScanSuccessResponse } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

interface FakeCtxOptions {
  headers?: Record<string, string>;
  body?: unknown;
}
function makeCtx(opts: FakeCtxOptions = {}) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    headers.set(k, v);
  }
  // Default content-type
  if (!headers.has("content-type") && opts.body !== undefined) {
    headers.set("content-type", "application/json");
  }

  const responseHeaders = new Headers();
  const ctx = {
    request: {
      headers,
      ip: "127.0.0.1",
      body: (_opts: { type: string }) => ({
        value: Promise.resolve(opts.body ?? {}),
      }),
    },
    response: {
      headers: responseHeaders,
      status: 0 as number,
      type: "" as string,
      body: undefined as unknown,
    },
    state: {},
  };
  return ctx;
}

function fakeProviderRepo(
  result: { providerId: string; apiKeyId: string } | null,
): DeliveryProviderRepository {
  return {
    verifyApiKey: () => Promise.resolve(result),
    findProviderById: () => Promise.resolve(null),
    createProvider: () => Promise.reject(new Error("not used")),
    createApiKey: () => Promise.reject(new Error("not used")),
  } as unknown as DeliveryProviderRepository;
}

function fakeScanServiceSuccess(
  resp: DeliveryScanSuccessResponse,
): DeliveryScanService {
  return {
    handleScan: () => Promise.resolve(resp),
  } as unknown as DeliveryScanService;
}

function fakeScanServiceThrows(err: unknown): DeliveryScanService {
  return {
    handleScan: () => Promise.reject(err),
  } as unknown as DeliveryScanService;
}

// =============================================================
// Auth
// =============================================================

Deno.test("scan route — missing x-delivery-provider-key returns 401", testOpts, async () => {
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo(null),
    service: fakeScanServiceSuccess({} as DeliveryScanSuccessResponse),
  });
  const ctx = makeCtx({ body: { token: "mlp-foo", intent: "pickup" } });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);
  assertEquals(ctx.response.status, 401);
  const body = ctx.response.body as { code?: string };
  assertEquals(body.code, "invalid_provider_key");
});

Deno.test("scan route — wrong key returns 401 with same code (no probe oracle)", testOpts, async () => {
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo(null),
    service: fakeScanServiceSuccess({} as DeliveryScanSuccessResponse),
  });
  const ctx = makeCtx({
    headers: { "x-delivery-provider-key": "bogus" },
    body: { token: "mlp-foo", intent: "pickup" },
  });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);
  assertEquals(ctx.response.status, 401);
  const body = ctx.response.body as { code?: string };
  assertEquals(body.code, "invalid_provider_key");
});

Deno.test("scan route — empty / whitespace key returns 401", testOpts, async () => {
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo({
      providerId: "p1",
      apiKeyId: "k1",
    }),
    service: fakeScanServiceSuccess({} as DeliveryScanSuccessResponse),
  });
  const ctx = makeCtx({
    headers: { "x-delivery-provider-key": "   " },
    body: { token: "mlp-foo", intent: "pickup" },
  });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);
  assertEquals(ctx.response.status, 401);
});

// =============================================================
// Success / service-side errors
// =============================================================

Deno.test("scan route — valid key + service success returns 200 + minimal body", testOpts, async () => {
  const successBody: DeliveryScanSuccessResponse = {
    packageReference: "PKG-2026-XYZ",
    deliveryStatus: "delivered",
    recipientType: "patient",
    recipientName: "Jane Doe",
    transitionedAt: "2026-05-13T08:00:00.000Z",
  };
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo({
      providerId: "p1",
      apiKeyId: "k1",
    }),
    service: fakeScanServiceSuccess(successBody),
  });

  const ctx = makeCtx({
    headers: { "x-delivery-provider-key": "raw-secret" },
    body: { token: "mlp-foo", intent: "deliver", recipientName: "Jane Doe" },
  });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);

  assertEquals(ctx.response.status, 200);
  assertEquals(ctx.response.body, successBody);
});

Deno.test("scan route — service throws conflict, status + code propagated", testOpts, async () => {
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo({
      providerId: "p1",
      apiKeyId: "k1",
    }),
    service: fakeScanServiceThrows(
      PrescriptionServiceError.conflict(
        "token_expired",
        "Delivery token has expired.",
      ),
    ),
  });

  const ctx = makeCtx({
    headers: { "x-delivery-provider-key": "raw-secret" },
    body: { token: "mlp-foo", intent: "pickup" },
  });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);

  assertEquals(ctx.response.status, 409);
  const body = ctx.response.body as { code?: string };
  assertEquals(body.code, "token_expired");
});

Deno.test("scan route — service throws unknown error, 500 with sanitized body", testOpts, async () => {
  const handler = createDeliveryScanHandler({
    providerRepo: fakeProviderRepo({
      providerId: "p1",
      apiKeyId: "k1",
    }),
    service: fakeScanServiceThrows(new Error("boom — internal detail")),
  });

  const ctx = makeCtx({
    headers: { "x-delivery-provider-key": "raw-secret" },
    body: { token: "mlp-foo", intent: "pickup" },
  });
  await handler(ctx as unknown as Parameters<typeof handler>[0]);

  assertEquals(ctx.response.status, 500);
  const body = ctx.response.body as { error?: string };
  assertEquals(body.error, "Internal Server Error");
  // The internal detail "boom" MUST NOT leak.
  const serialized = JSON.stringify(body);
  assertEquals(serialized.includes("boom"), false);
});
