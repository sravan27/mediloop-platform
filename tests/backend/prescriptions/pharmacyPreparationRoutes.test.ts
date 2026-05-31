/**
 * Phase 2 PR 4 — handler-level tests for the pharmacy preparation
 * routes.
 *
 * Covers:
 *   - startPreparation:  POST /api/pharmacy/prescriptions/:inboxId/start-preparation
 *   - getPreparation:    GET  /api/pharmacy/prescriptions/:inboxId/preparation
 *
 * No real HTTP server — a fabricated Oak context calls the handler
 * directly. The service is a double that captures arguments and
 * either resolves with a stubbed `PreparationSummary` or rejects
 * with a `PrescriptionServiceError`.
 *
 * Coverage:
 *   - happy path (200) for both endpoints with the full summary body
 *   - 401 when user / active context is missing
 *   - 400 invalid_inbox_id surfaces from service
 *   - 404 inbox_not_found surfaces from service
 *   - 409 invalid_inbox_status / concurrent_status_change surface
 *   - 403 role_cannot_access_pharmacy_inbox surfaces
 *   - inboxId param is forwarded to the service exactly as received
 *   - GET endpoint does not invoke startPreparation, and vice versa
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getPreparationHandler,
  startPreparationHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyPreparation.ts";
import { PharmacyPreparationService } from "../../../backend/modules/prescriptions/services/pharmacyPreparationService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  PharmacyInboxItem,
  PreparationSummary,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const INBOX_ID = "99999999-9999-4999-8999-999999999999";
const PHARMACY_TENANT = "66666666-6666-4666-8666-666666666666";
const PHARMACIST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHARMACIST_MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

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
}

function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});

  const url = new URL(
    `http://test.local${opts.path ?? "/api/pharmacy/prescriptions/x/preparation"}`,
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

function fakeInbox(
  overrides: Partial<PharmacyInboxItem> = {},
): PharmacyInboxItem {
  return {
    id: INBOX_ID,
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    pharmacyTenantId: PHARMACY_TENANT,
    sentByUserId: "22222222-2222-4222-8222-222222222222",
    routedByMembershipId: null,
    patientId: "22222222-2222-4222-8222-222222222222",
    status: "preparing",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: "2026-05-13T02:30:00.000Z",
    acceptedByMembershipId: PHARMACIST_MEMBERSHIP,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: "2026-05-13T03:00:00.000Z",
    preparationStartedByMembershipId: PHARMACIST_MEMBERSHIP,
    refillRequestId: null,
    updatedAt: "2026-05-13T03:00:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

function fakeSummary(
  overrides: Partial<PreparationSummary> = {},
): PreparationSummary {
  return {
    inbox: fakeInbox(),
    prescription: {
      id: "11111111-1111-4111-8111-111111111111",
      patientId: "22222222-2222-4222-8222-222222222222",
      professionalTenantId: "44444444-4444-4444-8444-444444444444",
      countryCode: "FR",
      prescriberType: "doctor",
      prescriptionType: "normal",
      signedAt: "2026-05-13T01:00:00.000Z",
      status: "sent_to_pharmacy",
      prescriptionSecurityLevel: "internal",
    },
    preparationStartedAt: "2026-05-13T03:00:00.000Z",
    preparationStartedByMembershipId: PHARMACIST_MEMBERSHIP,
    items: [],
    overallStatus: "ready_to_assemble",
    securedRefill: null,
    uploadedDocumentTrust: null,
    ...overrides,
  } as PreparationSummary;
}

interface ServiceCalls {
  startPreparation: Array<{ inboxId: string; actorTenantId: string }>;
  getPreparation: Array<{ inboxId: string; actorTenantId: string }>;
}

function makeService(opts: {
  startResult?: PreparationSummary;
  startError?: PrescriptionServiceError;
  getResult?: PreparationSummary;
  getError?: PrescriptionServiceError;
} = {}): { service: PharmacyPreparationService; calls: ServiceCalls } {
  const calls: ServiceCalls = { startPreparation: [], getPreparation: [] };
  const service = {
    startPreparation: (actor: { tenantId: string }, inboxId: string) => {
      calls.startPreparation.push({
        inboxId,
        actorTenantId: actor.tenantId,
      });
      if (opts.startError) return Promise.reject(opts.startError);
      return Promise.resolve(opts.startResult ?? fakeSummary());
    },
    getPreparation: (actor: { tenantId: string }, inboxId: string) => {
      calls.getPreparation.push({
        inboxId,
        actorTenantId: actor.tenantId,
      });
      if (opts.getError) return Promise.reject(opts.getError);
      return Promise.resolve(opts.getResult ?? fakeSummary());
    },
  } as unknown as PharmacyPreparationService;
  return { service, calls };
}

// ---------------------------------------------------------------------------
// POST /start-preparation
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 200 with full summary on success",
  async fn() {
    const { service, calls } = makeService();
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.startPreparation.length, 1);
    assertEquals(calls.startPreparation[0].inboxId, INBOX_ID);
    assertEquals(calls.startPreparation[0].actorTenantId, PHARMACY_TENANT);
    assertEquals(calls.getPreparation.length, 0);
    const body = captured.body as PreparationSummary;
    assertEquals(body.overallStatus, "ready_to_assemble");
    assertEquals(body.inbox.id, INBOX_ID);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 401 when no authenticated user",
  async fn() {
    const { service, calls } = makeService();
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate({ user: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.startPreparation.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 401 when no active context",
  async fn() {
    const { service, calls } = makeService();
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate({ activeContext: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.startPreparation.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 400 invalid_inbox_id from service",
  async fn() {
    const { service } = makeService({
      startError: PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      ),
    });
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate({ params: { inboxId: "not-a-uuid" } });
    await handler(ctx as never);
    assertEquals(captured.status, 400);
    assertEquals(
      (captured.body as { code: string }).code,
      "invalid_inbox_id",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 404 inbox_not_found surfaces",
  async fn() {
    const { service } = makeService({
      startError: PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      ),
    });
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 404);
    assertEquals(
      (captured.body as { code: string }).code,
      "inbox_not_found",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 409 invalid_inbox_status surfaces",
  async fn() {
    const { service } = makeService({
      startError: PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        'Inbox row is in status "rejected" and cannot start preparation.',
        { currentStatus: "rejected", expectedStatus: "accepted" },
      ),
    });
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    assertEquals(
      (captured.body as { code: string }).code,
      "invalid_inbox_status",
    );
    assertEquals(
      (captured.body as { details?: { currentStatus?: string } }).details
        ?.currentStatus,
      "rejected",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 409 concurrent_status_change surfaces",
  async fn() {
    const { service } = makeService({
      startError: PrescriptionServiceError.conflict(
        "concurrent_status_change",
        "Inbox row changed concurrently; please reload.",
      ),
    });
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    assertEquals(
      (captured.body as { code: string }).code,
      "concurrent_status_change",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — 403 role_cannot_access_pharmacy_inbox surfaces",
  async fn() {
    const { service } = makeService({
      startError: PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may access pharmacy inboxes.",
        { role: "doctor" },
      ),
    });
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate({
      user: { id: PHARMACIST_ID, role: "doctor" },
    });
    await handler(ctx as never);
    assertEquals(captured.status, 403);
    assertEquals(
      (captured.body as { code: string }).code,
      "role_cannot_access_pharmacy_inbox",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "POST /start-preparation — unexpected throw → 500",
  async fn() {
    const service = {
      startPreparation: () => Promise.reject(new Error("boom")),
      getPreparation: () => Promise.resolve(fakeSummary()),
    } as unknown as PharmacyPreparationService;
    const handler = startPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 500);
  },
});

// ---------------------------------------------------------------------------
// GET /preparation
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "GET /preparation — 200 with summary on success; no startPreparation invocation",
  async fn() {
    const { service, calls } = makeService();
    const handler = getPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.getPreparation.length, 1);
    assertEquals(calls.startPreparation.length, 0);
    const body = captured.body as PreparationSummary;
    assertEquals(body.preparationStartedAt, "2026-05-13T03:00:00.000Z");
  },
});

Deno.test({
  ...testOpts,
  name: "GET /preparation — forwards inboxId param to service",
  async fn() {
    const { service, calls } = makeService();
    const handler = getPreparationHandler(service);
    const customId = "11112222-3333-4444-8555-666677778888";
    const { ctx, captured } = fabricate({ params: { inboxId: customId } });
    await handler(ctx as never);
    assertEquals(captured.status, 200);
    assertEquals(calls.getPreparation[0].inboxId, customId);
  },
});

Deno.test({
  ...testOpts,
  name: "GET /preparation — 401 when active context missing",
  async fn() {
    const { service, calls } = makeService();
    const handler = getPreparationHandler(service);
    const { ctx, captured } = fabricate({ activeContext: null });
    await handler(ctx as never);
    assertEquals(captured.status, 401);
    assertEquals(calls.getPreparation.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name: "GET /preparation — 404 inbox_not_found surfaces",
  async fn() {
    const { service } = makeService({
      getError: PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      ),
    });
    const handler = getPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 404);
    assertEquals(
      (captured.body as { code: string }).code,
      "inbox_not_found",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "GET /preparation — 409 invalid_inbox_status surfaces (not yet preparing)",
  async fn() {
    const { service } = makeService({
      getError: PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        'Inbox row is in status "accepted"; preparation view is only available while preparing.',
        { currentStatus: "accepted", expectedStatus: "preparing" },
      ),
    });
    const handler = getPreparationHandler(service);
    const { ctx, captured } = fabricate();
    await handler(ctx as never);
    assertEquals(captured.status, 409);
    assertEquals(
      (captured.body as { code: string }).code,
      "invalid_inbox_status",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "GET /preparation — 400 invalid_inbox_id surfaces",
  async fn() {
    const { service } = makeService({
      getError: PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      ),
    });
    const handler = getPreparationHandler(service);
    const { ctx, captured } = fabricate({ params: { inboxId: "x" } });
    await handler(ctx as never);
    assertEquals(captured.status, 400);
    assertEquals(
      (captured.body as { code: string }).code,
      "invalid_inbox_id",
    );
  },
});
