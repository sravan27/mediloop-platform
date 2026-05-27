/**
 * Phase 2 PR 5 — handler-level tests for pharmacy order routes.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/assemble-order
 *   GET  /api/pharmacy/prescriptions/:inboxId/order
 *
 * No HTTP server. Fabricated Oak context calls handlers directly;
 * the service is doubled.
 *
 * Coverage:
 *   - 200 happy paths for both endpoints with the assembled summary
 *     body surfaced as-is
 *   - 401 when user / active context is missing
 *   - 400 invalid_json when the body is unparseable
 *   - 4xx codes propagated from the service (invalid_inbox_id,
 *     invalid_inbox_status, role_cannot_access_pharmacy_inbox,
 *     order_locked_for_assembly, concurrent_assembly,
 *     order_not_found)
 *   - the inboxId param is forwarded to the service verbatim
 *   - the request body is forwarded to assembleOrder verbatim
 *   - GET handler never calls assembleOrder and vice versa
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assembleOrderHandler,
  getOrderHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyOrders.ts";
import { PharmacyOrderAssemblyService } from "../../../backend/modules/prescriptions/services/pharmacyOrderAssemblyService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  AssembledOrderSummary,
  AssembleOrderInput,
  PharmacyOrder,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const PHARMACIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHARMACIST_MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RX_ID = "11111111-1111-4111-8111-111111111111";
const RX_ITEM_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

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
  path?: string;
  /** JSON payload. If `__invalid` is true, body() will throw. */
  body?: unknown;
}
function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});

  const url = new URL(
    `http://test.local${
      opts.path ?? "/api/pharmacy/prescriptions/x/assemble-order"
    }`,
  );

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
    params: opts.params ?? { inboxId: INBOX_ID },
    request: {
      ip: "127.0.0.1",
      headers: requestHeaders,
      url,
      body: (_args: unknown) => ({
        value: (opts.body as { __invalid?: boolean })?.__invalid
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
    id: "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
    prescriptionId: RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: PHARMACIST_MEMBERSHIP,
    patientId: "22222222-2222-4222-8222-222222222222",
    status: "draft",
    partialOrderReason: null,
    paymentId: null,
    totalAmount: null,
    reimbursedAmount: null,
    patientDueAmount: null,
    currencyCode: "EUR",
    assembledAt: "2026-05-13T04:00:00.000Z",
    assembledByMembershipId: PHARMACIST_MEMBERSHIP,
    lockedForPaymentAt: null,
    lockedByMembershipId: null,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-13T04:00:00.000Z",
    paidAt: null,
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakeSummary(): AssembledOrderSummary {
  return {
    order: fakeOrder(),
    items: [],
    kindCounts: { exact: 1, generic: 0, unavailable: 0, deferred: 0 },
    patientChoiceCounts: {
      accepted_generic: 0,
      refused_generic: 0,
      wants_later_delivery: 0,
      transfer_remaining_to_other_pharmacy: 0,
    },
  };
}

interface ServiceCalls {
  assembleOrder: Array<{
    inboxId: string;
    actorTenantId: string;
    body: AssembleOrderInput;
  }>;
  getOrder: Array<{ inboxId: string; actorTenantId: string }>;
}

function makeService(opts: {
  assembleResult?: AssembledOrderSummary;
  assembleError?: PrescriptionServiceError;
  getResult?: AssembledOrderSummary;
  getError?: PrescriptionServiceError;
} = {}): { service: PharmacyOrderAssemblyService; calls: ServiceCalls } {
  const calls: ServiceCalls = { assembleOrder: [], getOrder: [] };
  const service = {
    assembleOrder: (
      actor: { tenantId: string },
      inboxId: string,
      body: AssembleOrderInput,
    ) => {
      calls.assembleOrder.push({
        inboxId,
        actorTenantId: actor.tenantId,
        body,
      });
      if (opts.assembleError) return Promise.reject(opts.assembleError);
      return Promise.resolve(opts.assembleResult ?? fakeSummary());
    },
    getOrder: (actor: { tenantId: string }, inboxId: string) => {
      calls.getOrder.push({ inboxId, actorTenantId: actor.tenantId });
      if (opts.getError) return Promise.reject(opts.getError);
      return Promise.resolve(opts.getResult ?? fakeSummary());
    },
  } as unknown as PharmacyOrderAssemblyService;
  return { service, calls };
}

const BODY_OK: AssembleOrderInput = {
  items: [{
    prescriptionItemId: RX_ITEM_1,
    fulfilmentKind: "exact",
    quantity: 30,
  }],
};

// ---------------------------------------------------------------------------
// POST /assemble-order
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — 200 with full summary; service called with body verbatim",
  async fn() {
    const { service, calls } = makeService();
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(captured.type, "json");
    assertEquals(calls.assembleOrder.length, 1);
    assertEquals(calls.assembleOrder[0].inboxId, INBOX_ID);
    assertEquals(calls.assembleOrder[0].actorTenantId, PHARMACY_TENANT);
    assertEquals(calls.assembleOrder[0].body, BODY_OK);
    const body = captured.body as { kindCounts: { exact: number } };
    assertEquals(body.kindCounts.exact, 1);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — 401 when user is missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ user: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.assembleOrder.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — 401 when activeContext is missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ activeContext: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.assembleOrder.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — 400 invalid_json when body parser throws",
  async fn() {
    const { service, calls } = makeService();
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: { __invalid: true } });
    await handler(ctx as never);
    assertEquals(captured.status, 400);
    const body = captured.body as { code: string };
    assertEquals(body.code, "invalid_json");
    assertEquals(calls.assembleOrder.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — surfaces service 400 missing_prescription_items",
  async fn() {
    const { service } = makeService({
      assembleError: PrescriptionServiceError.badRequest(
        "missing_prescription_items",
        "Request must cover every prescription item.",
      ),
    });
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 400);
    const body = captured.body as { code: string };
    assertEquals(body.code, "missing_prescription_items");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — surfaces 404 inbox_not_found",
  async fn() {
    const { service } = makeService({
      assembleError: PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      ),
    });
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 404);
    const body = captured.body as { code: string };
    assertEquals(body.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — surfaces 409 order_locked_for_assembly",
  async fn() {
    const { service } = makeService({
      assembleError: PrescriptionServiceError.conflict(
        "order_locked_for_assembly",
        "Existing order is past draft.",
      ),
    });
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    const body = captured.body as { code: string };
    assertEquals(body.code, "order_locked_for_assembly");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — surfaces 409 concurrent_assembly",
  async fn() {
    const { service } = makeService({
      assembleError: PrescriptionServiceError.conflict(
        "concurrent_assembly",
        "race",
      ),
    });
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    const body = captured.body as { code: string };
    assertEquals(body.code, "concurrent_assembly");
  },
});

Deno.test({
  ...testOpts,
  name: "POST /assemble-order — surfaces 403 role_cannot_access_pharmacy_inbox",
  async fn() {
    const { service } = makeService({
      assembleError: PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may access pharmacy inboxes.",
      ),
    });
    const handler = assembleOrderHandler(service);
    const { ctx, captured } = fabricate({ body: BODY_OK });
    await handler(ctx as never);
    assertEquals(captured.status, 403);
    const body = captured.body as { code: string };
    assertEquals(body.code, "role_cannot_access_pharmacy_inbox");
  },
});

// ---------------------------------------------------------------------------
// GET /order
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "GET /order — 200 with assembled summary on success",
  async fn() {
    const { service, calls } = makeService();
    const handler = getOrderHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(captured.type, "json");
    assertEquals(calls.getOrder.length, 1);
    assertEquals(calls.assembleOrder.length, 0); // POST handler not called
  },
});

Deno.test({
  ...testOpts,
  name: "GET /order — 404 order_not_found when service rejects",
  async fn() {
    const { service } = makeService({
      getError: PrescriptionServiceError.notFound(
        "order_not_found",
        "No order yet.",
      ),
    });
    const handler = getOrderHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 404);
    const body = captured.body as { code: string };
    assertEquals(body.code, "order_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "GET /order — 401 when user is missing; service not called",
  async fn() {
    const { service, calls } = makeService();
    const handler = getOrderHandler(service);
    const { ctx, captured } = fabricate({ user: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.getOrder.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "GET /order — surfaces 409 invalid_inbox_status",
  async fn() {
    const { service } = makeService({
      getError: PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        "not preparing",
      ),
    });
    const handler = getOrderHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    const body = captured.body as { code: string };
    assertEquals(body.code, "invalid_inbox_status");
  },
});

Deno.test({
  ...testOpts,
  name: "GET /order — forwards :inboxId param to service verbatim",
  async fn() {
    const { service, calls } = makeService();
    const handler = getOrderHandler(service);
    const { ctx } = fabricate({
      params: { inboxId: "deadbeef-dead-4dad-8dad-deaddeaddead" },
    });
    await handler(ctx as never);
    assertEquals(
      calls.getOrder[0].inboxId,
      "deadbeef-dead-4dad-8dad-deaddeaddead",
    );
  },
});
