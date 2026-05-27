/**
 * Phase 2 PR 6a — handler-level tests for the order-payment routes.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment
 *   POST /api/prescriptions/orders/:orderId/request-payment
 *   GET  /api/prescriptions/orders/:orderId/payment-info
 *
 * No HTTP server. Fabricated Oak context calls handlers directly;
 * `OrderPaymentService` is doubled.
 *
 * Coverage:
 *   - 200 happy paths for all three endpoints, with the service
 *     return value surfaced as-is
 *   - 401 when user is missing
 *   - 4xx propagated from service (invalid_inbox_id,
 *     missing_active_context, payment_provider_error, etc.)
 *   - body forwarded verbatim
 *   - params forwarded verbatim
 *   - invalid JSON in lock body -> 400 invalid_json
 *   - empty body accepted (Content-Length: 0 short-circuits the
 *     JSON parser)
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  lockForPaymentHandler,
  paymentInfoHandler,
  requestPaymentHandler,
} from "../../../backend/modules/prescriptions/routes/orderPayment.ts";
import { OrderPaymentService } from "../../../backend/modules/prescriptions/services/orderPaymentService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  LockOrderForPaymentInput,
  OrderPaymentInfo,
  PaymentSessionSummary,
  PharmacyOrder,
  RequestPaymentSessionInput,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const ORDER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const PHARMACIST_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PHARMACIST_MEMBERSHIP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

interface CtxOpts {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  params?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  invalidJson?: boolean;
  noBody?: boolean;
}
function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers({
    ...(opts.noBody ? { "content-length": "0" } : { "content-length": "10" }),
    ...opts.headers,
  });

  const url = new URL("http://test.local/api/dummy");

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: PHARMACIST_ID,
        role: "pharmacist",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: PHARMACY_TENANT,
          membershipId: PHARMACIST_MEMBERSHIP,
          tenantRole: "pharmacist",
        },
    },
    params: opts.params ?? { inboxId: INBOX_ID, orderId: ORDER_ID },
    request: {
      ip: "127.0.0.1",
      headers: requestHeaders,
      url,
      body: (_args: unknown) => ({
        value: opts.invalidJson
          ? Promise.reject(new Error("bad json"))
          : Promise.resolve(opts.body ?? {}),
      }),
    },
    response: {
      headers: responseHeaders,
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
        return captured.type;
      },
      set type(v: string | undefined) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: PHARMACIST_MEMBERSHIP,
    patientId: PATIENT_ID,
    status: "awaiting_payment",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: 75,
    reimbursedAmount: 0,
    patientDueAmount: 75,
    currencyCode: "EUR",
    assembledAt: "2026-05-13T04:00:00.000Z",
    assembledByMembershipId: PHARMACIST_MEMBERSHIP,
    lockedForPaymentAt: "2026-05-14T01:00:00.000Z",
    lockedByMembershipId: PHARMACIST_MEMBERSHIP,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-14T01:00:00.000Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakeSummary(): PaymentSessionSummary {
  return {
    orderId: ORDER_ID,
    paymentRecordId: "20000000-0000-4000-8000-000000000001",
    provider: "stripe",
    status: "pending",
    amount: 75,
    currencyCode: "EUR",
    checkoutUrl: "https://stripe.test/cs_test_111",
    expiresAt: "2026-05-14T13:00:00.000Z",
    createdAt: "2026-05-14T01:00:00.000Z",
  };
}

function fakeInfo(): OrderPaymentInfo {
  return {
    order: fakeOrder(),
    items: [],
    paymentSession: fakeSummary(),
  };
}

interface ServiceCalls {
  lock: Array<{
    inboxId: string;
    actorRole: string;
    body: LockOrderForPaymentInput;
  }>;
  renew: Array<{
    orderId: string;
    actorRole: string;
    body: RequestPaymentSessionInput;
  }>;
  info: Array<{ orderId: string; actorRole: string }>;
}

function makeService(opts: {
  lockResult?: PaymentSessionSummary;
  lockError?: PrescriptionServiceError;
  renewResult?: PaymentSessionSummary;
  renewError?: PrescriptionServiceError;
  infoResult?: OrderPaymentInfo;
  infoError?: PrescriptionServiceError;
} = {}): { service: OrderPaymentService; calls: ServiceCalls } {
  const calls: ServiceCalls = { lock: [], renew: [], info: [] };
  const service = {
    lockForPayment: (
      actor: { role: string },
      inboxId: string,
      body: LockOrderForPaymentInput,
    ) => {
      calls.lock.push({ inboxId, actorRole: actor.role, body });
      if (opts.lockError) return Promise.reject(opts.lockError);
      return Promise.resolve(opts.lockResult ?? fakeSummary());
    },
    renewPaymentSession: (
      actor: { role: string },
      orderId: string,
      body: RequestPaymentSessionInput,
    ) => {
      calls.renew.push({ orderId, actorRole: actor.role, body });
      if (opts.renewError) return Promise.reject(opts.renewError);
      return Promise.resolve(opts.renewResult ?? fakeSummary());
    },
    getPaymentInfo: (actor: { role: string }, orderId: string) => {
      calls.info.push({ orderId, actorRole: actor.role });
      if (opts.infoError) return Promise.reject(opts.infoError);
      return Promise.resolve(opts.infoResult ?? fakeInfo());
    },
  } as unknown as OrderPaymentService;
  return { service, calls };
}

// ===========================================================================
// POST .../lock-for-payment
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "POST /lock-for-payment — 200 summary; body + inboxId forwarded to service",
  async fn() {
    const { service, calls } = makeService();
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({
      body: { successUrl: "https://app.test/ok" },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(captured.type, "json");
    assertEquals(calls.lock.length, 1);
    assertEquals(calls.lock[0].inboxId, INBOX_ID);
    assertEquals(calls.lock[0].actorRole, "pharmacist");
    assertEquals(
      (calls.lock[0].body as LockOrderForPaymentInput).successUrl,
      "https://app.test/ok",
    );
    const body = captured.body as PaymentSessionSummary;
    assertEquals(body.provider, "stripe");
    assertEquals(body.amount, 75);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /lock-for-payment — empty body (Content-Length: 0) -> defaults",
  async fn() {
    const { service, calls } = makeService();
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({ noBody: true });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.lock[0].body, {});
  },
});

Deno.test({
  ...testOpts,
  name: "POST /lock-for-payment — invalid JSON -> 400 invalid_json",
  async fn() {
    const { service, calls } = makeService();
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({ invalidJson: true });
    await handler(ctx as never);
    assertEquals(captured.status, 400);
    assertEquals(calls.lock.length, 0);
    const body = captured.body as { code: string };
    assertEquals(body.code, "invalid_json");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /lock-for-payment — 401 when user missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({ user: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.lock.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /lock-for-payment — 409 propagated from service",
  async fn() {
    const { service } = makeService({
      lockError: PrescriptionServiceError.conflict(
        "invalid_order_status",
        "Order is in status paid.",
        { currentStatus: "paid" },
      ),
    });
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({ body: {} });
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    const body = captured.body as { code: string; details: { currentStatus: string } };
    assertEquals(body.code, "invalid_order_status");
    assertEquals(body.details.currentStatus, "paid");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /lock-for-payment — 502 payment_provider_error propagated",
  async fn() {
    const { service } = makeService({
      lockError: new PrescriptionServiceError(
        502,
        "payment_provider_error",
        "Stripe is down",
      ),
    });
    const handler = lockForPaymentHandler(service);
    const { ctx, captured } = fabricate({ body: {} });
    await handler(ctx as never);
    assertEquals(captured.status, 502);
    const body = captured.body as { code: string };
    assertEquals(body.code, "payment_provider_error");
  },
});

// ===========================================================================
// POST .../request-payment (patient)
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "POST /request-payment — 200 summary; orderId + body forwarded to service",
  async fn() {
    const { service, calls } = makeService();
    const handler = requestPaymentHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PATIENT_ID, role: "patient" },
      activeContext: null,
      params: { orderId: ORDER_ID },
      body: { force: true },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.renew.length, 1);
    assertEquals(calls.renew[0].orderId, ORDER_ID);
    assertEquals(calls.renew[0].actorRole, "patient");
    assertEquals(
      (calls.renew[0].body as RequestPaymentSessionInput).force,
      true,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /request-payment — 404 propagated from service",
  async fn() {
    const { service } = makeService({
      renewError: PrescriptionServiceError.notFound(
        "order_not_found",
        "no",
      ),
    });
    const handler = requestPaymentHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PATIENT_ID, role: "patient" },
      params: { orderId: ORDER_ID },
      body: {},
    });
    await handler(ctx as never);
    assertEquals(captured.status, 404);
    const body = captured.body as { code: string };
    assertEquals(body.code, "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /request-payment — 401 when user missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = requestPaymentHandler(service);
    const { ctx, captured } = fabricate({
      user: null,
      params: { orderId: ORDER_ID },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.renew.length, 0);
  },
});

// ===========================================================================
// GET .../payment-info
// ===========================================================================

Deno.test({
  ...testOpts,
  name: "GET /payment-info — 200 with order + items + session",
  async fn() {
    const { service, calls } = makeService();
    const handler = paymentInfoHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PATIENT_ID, role: "patient" },
      params: { orderId: ORDER_ID },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.info.length, 1);
    assertEquals(calls.info[0].orderId, ORDER_ID);
    const body = captured.body as OrderPaymentInfo;
    assertEquals(body.order.id, ORDER_ID);
    assertEquals(body.paymentSession?.provider, "stripe");
  },
});

Deno.test({
  ...testOpts,
  name: "GET /payment-info — 404 propagated from service",
  async fn() {
    const { service } = makeService({
      infoError: PrescriptionServiceError.notFound(
        "order_not_found",
        "no",
      ),
    });
    const handler = paymentInfoHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PATIENT_ID, role: "patient" },
      params: { orderId: ORDER_ID },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 404);
  },
});

Deno.test({
  ...testOpts,
  name: "GET /payment-info — 401 when user missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = paymentInfoHandler(service);
    const { ctx, captured } = fabricate({
      user: null,
      params: { orderId: ORDER_ID },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.info.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "GET /payment-info — unexpected error -> 500",
  async fn() {
    const { service } = makeService({
      infoError: new Error("boom") as unknown as PrescriptionServiceError,
    });
    const handler = paymentInfoHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PATIENT_ID, role: "patient" },
      params: { orderId: ORDER_ID },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 500);
  },
});
