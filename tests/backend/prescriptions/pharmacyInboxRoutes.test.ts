/**
 * Phase 2 PR 3 — handler-level tests for the pharmacy inbox routes.
 *
 * Covers each handler in `routes/pharmacyInbox.ts`:
 *   - list:    GET /api/pharmacy/prescriptions
 *   - get:     GET /api/pharmacy/prescriptions/:id
 *   - accept:  POST /api/pharmacy/prescriptions/:id/accept
 *   - reject:  POST /api/pharmacy/prescriptions/:id/reject
 *
 * No real HTTP server: a fabricated Oak context provides the
 * minimum surface the handler needs (state.user, state.activeContext,
 * params, response). The service is a double that captures its
 * arguments and either resolves with a stubbed result or rejects
 * with a `PrescriptionServiceError`.
 *
 * Coverage:
 *   - happy paths (200) for all four endpoints with correct body shape
 *   - 401 when the user / active context is missing
 *   - 404 inbox_not_found is surfaced
 *   - 400 invalid_inbox_id from service surfaces with its code
 *   - 409 invalid_inbox_status / concurrent_status_change surface
 *   - 403 role_cannot_access_pharmacy_inbox surfaces
 *   - reject: optional reason body is forwarded; absent body → reason null
 *   - list: limit / status query params are forwarded as strings
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  acceptInboxHandler,
  getInboxHandler,
  listInboxHandler,
  rejectInboxHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyInbox.ts";
import { PharmacyInboxService } from "../../../backend/modules/prescriptions/services/pharmacyInboxService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyInboxItem,
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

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
  jsonBody?: unknown;
  queryString?: string;
  omitJsonContent?: boolean;
}
function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});

  if (!opts.omitJsonContent) {
    if (!requestHeaders.has("content-type")) {
      requestHeaders.set("content-type", "application/json");
    }
    if (!requestHeaders.has("content-length")) {
      requestHeaders.set("content-length", "42");
    }
  } else {
    requestHeaders.set("content-length", "0");
  }

  const url = new URL(
    `http://test.local/api/pharmacy/prescriptions${
      opts.queryString ? "?" + opts.queryString : ""
    }`,
  );

  const bodyFn = ({ type }: { type: string }) => {
    if (type !== "json") throw new Error("only json supported in fabricate");
    return { value: Promise.resolve(opts.jsonBody ?? {}) };
  };

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        role: "pharmacist",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "66666666-6666-4666-8666-666666666666",
          membershipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          tenantRole: "pharmacist",
        },
    },
    params: opts.params ?? {
      id: "99999999-9999-4999-8999-999999999999",
    },
    request: {
      ip: "127.0.0.1",
      headers: requestHeaders,
      url,
      body: bodyFn,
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

function fakeInbox(overrides: Partial<PharmacyInboxItem> = {}): PharmacyInboxItem {
  return {
    id: "99999999-9999-4999-8999-999999999999",
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
    sentByUserId: "22222222-2222-4222-8222-222222222222",
    routedByMembershipId: null,
    patientId: "22222222-2222-4222-8222-222222222222",
    status: "received",
    createdAt: "2026-05-13T02:00:00.000Z",
    viewedAt: null,
    acceptedAt: null,
    acceptedByMembershipId: null,
    rejectedAt: null,
    rejectedByMembershipId: null,
    rejectionReason: null,
    preparationStartedAt: null,
    preparationStartedByMembershipId: null,
    refillRequestId: null,
    updatedAt: "2026-05-13T02:00:00.000Z",
    ...overrides,
  } as PharmacyInboxItem;
}

function fakeRx(): Prescription {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T01:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T01:00:00.000Z",
  } as Prescription;
}

interface ServiceDoubleOpts {
  list?: PharmacyInboxItem[];
  detail?: { inbox: PharmacyInboxItem; prescription: Prescription; items: PrescriptionItem[] };
  accepted?: PharmacyInboxItem;
  rejected?: PharmacyInboxItem;
  listThrows?: PrescriptionServiceError;
  getThrows?: PrescriptionServiceError;
  acceptThrows?: PrescriptionServiceError;
  rejectThrows?: PrescriptionServiceError;
}

function makeServiceDouble(opts: ServiceDoubleOpts = {}): {
  svc: PharmacyInboxService;
  captured: {
    list?: { actor: PrescriptionActor; query: { limit: string | null; status: string | null } };
    get?: { actor: PrescriptionActor; id: string };
    accept?: { actor: PrescriptionActor; id: string };
    reject?: { actor: PrescriptionActor; id: string; reason: string | null };
  };
} {
  const captured: ReturnType<typeof makeServiceDouble>["captured"] = {};
  const svc = {
    list: (actor: PrescriptionActor, query: { limit: string | null; status: string | null }) => {
      captured.list = { actor, query };
      if (opts.listThrows) return Promise.reject(opts.listThrows);
      return Promise.resolve({ items: opts.list ?? [fakeInbox()] });
    },
    getById: (actor: PrescriptionActor, id: string) => {
      captured.get = { actor, id };
      if (opts.getThrows) return Promise.reject(opts.getThrows);
      return Promise.resolve(
        opts.detail ?? { inbox: fakeInbox(), prescription: fakeRx(), items: [] },
      );
    },
    accept: (actor: PrescriptionActor, id: string) => {
      captured.accept = { actor, id };
      if (opts.acceptThrows) return Promise.reject(opts.acceptThrows);
      return Promise.resolve(opts.accepted ?? fakeInbox({ status: "accepted" }));
    },
    reject: (
      actor: PrescriptionActor,
      id: string,
      body: { reason?: string | null },
    ) => {
      captured.reject = { actor, id, reason: body?.reason ?? null };
      if (opts.rejectThrows) return Promise.reject(opts.rejectThrows);
      return Promise.resolve(opts.rejected ?? fakeInbox({ status: "rejected" }));
    },
  } as unknown as PharmacyInboxService;
  return { svc, captured };
}

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list handler — 200 with items, forwards limit + status query params",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({
      queryString: "limit=50&status=accepted",
    });
    await listInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { items: PharmacyInboxItem[] };
    assertEquals(body.items.length, 1);
    assertEquals(captured.list?.query.limit, "50");
    assertEquals(captured.list?.query.status, "accepted");
  },
});

Deno.test({
  ...testOpts,
  name: "list handler — 401 without user",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await listInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "list handler — 400 invalid_status surfaces from service",
  async fn() {
    const { svc } = makeServiceDouble({
      listThrows: PrescriptionServiceError.badRequest(
        "invalid_status",
        "status must be one of …",
      ),
    });
    const { ctx, captured: res } = fabricate({ queryString: "status=bad" });
    await listInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
    const body = res.body as { code: string };
    assertEquals(body.code, "invalid_status");
  },
});

// ---------------------------------------------------------------------------
// get
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "get handler — 200 with { inbox, prescription, items } body",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate();
    await getInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { inbox: PharmacyInboxItem; prescription: Prescription };
    assertEquals(body.inbox.id, "99999999-9999-4999-8999-999999999999");
    assertEquals(body.prescription.id, "11111111-1111-4111-8111-111111111111");
    assertEquals(captured.get?.id, "99999999-9999-4999-8999-999999999999");
  },
});

Deno.test({
  ...testOpts,
  name: "get handler — 404 inbox_not_found is surfaced",
  async fn() {
    const { svc } = makeServiceDouble({
      getThrows: PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Inbox row does not exist.",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await getInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
    const body = res.body as { code: string };
    assertEquals(body.code, "inbox_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "get handler — 400 invalid_inbox_id surfaces with code",
  async fn() {
    const { svc } = makeServiceDouble({
      getThrows: PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      ),
    });
    const { ctx, captured: res } = fabricate({ params: { id: "bad" } });
    await getInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
    const body = res.body as { code: string };
    assertEquals(body.code, "invalid_inbox_id");
  },
});

// ---------------------------------------------------------------------------
// accept
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "accept handler — 200 with the accepted inbox row",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate();
    await acceptInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { inbox: PharmacyInboxItem };
    assertEquals(body.inbox.status, "accepted");
    assertEquals(captured.accept?.id, "99999999-9999-4999-8999-999999999999");
  },
});

Deno.test({
  ...testOpts,
  name:
    "accept handler — 409 invalid_inbox_status surfaces with currentStatus detail",
  async fn() {
    const { svc } = makeServiceDouble({
      acceptThrows: PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        "Inbox is in status 'rejected'.",
        { currentStatus: "rejected", expectedStatus: "received" },
      ),
    });
    const { ctx, captured: res } = fabricate();
    await acceptInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as {
      code: string;
      details?: { currentStatus: string };
    };
    assertEquals(body.code, "invalid_inbox_status");
    assertEquals(body.details?.currentStatus, "rejected");
  },
});

Deno.test({
  ...testOpts,
  name: "accept handler — 403 role_cannot_access_pharmacy_inbox surfaces",
  async fn() {
    const { svc } = makeServiceDouble({
      acceptThrows: PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Pharmacy roles only.",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await acceptInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 403);
    const body = res.body as { code: string };
    assertEquals(body.code, "role_cannot_access_pharmacy_inbox");
  },
});

// ---------------------------------------------------------------------------
// reject
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "reject handler — 200, body.reason forwarded to service",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({
      jsonBody: { reason: "out of stock" },
    });
    await rejectInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { inbox: PharmacyInboxItem };
    assertEquals(body.inbox.status, "rejected");
    assertEquals(captured.reject?.reason, "out of stock");
  },
});

Deno.test({
  ...testOpts,
  name: "reject handler — empty/no body → reason null",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ omitJsonContent: true });
    await rejectInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    assertEquals(captured.reject?.reason, null);
  },
});

Deno.test({
  ...testOpts,
  name:
    "reject handler — 409 concurrent_status_change is surfaced with code",
  async fn() {
    const { svc } = makeServiceDouble({
      rejectThrows: PrescriptionServiceError.conflict(
        "concurrent_status_change",
        "Inbox changed concurrently.",
        { currentStatus: "accepted" },
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await rejectInboxHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as { code: string };
    assertEquals(body.code, "concurrent_status_change");
  },
});
