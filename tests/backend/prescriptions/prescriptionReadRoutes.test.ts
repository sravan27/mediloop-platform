/**
 * Phase 2 PR 4 — handler-level tests for the prescription read routes.
 *
 * The handlers run against a fabricated minimal Oak context (no HTTP
 * server, no Application). This lets us assert:
 *   - status codes for auth + service errors
 *   - that the route layer correctly extracts `ctx.state.user.id` +
 *     `ctx.state.activeContext.{tenantId, membershipId}` and hands the
 *     service a fully-resolved actor with the user's role
 *   - that query-string parameters reach the service intact
 *   - the response body shape (`items` / `prescription`, `nextCursor`)
 *
 * Role-guard behaviour for POST/PATCH is owned by the existing
 * `prescriptionRoutes.test.ts`; we do NOT re-test it here. GET routes
 * deliberately have NO role guard, so any authenticated user with an
 * active context can hit them — the service's visibility rules decide
 * what they actually see (and those rules are unit-tested in
 * `prescriptionReadService.test.ts`).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getPrescriptionHandler,
  listPrescriptionItemsHandler,
  listPrescriptionsHandler,
} from "../../../backend/modules/prescriptions/routes/prescriptions.ts";
import {
  PrescriptionService,
  type PrescriptionActor,
} from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Fabricated Oak context (extends the drafting-routes pattern with URL
// + searchParams so we can pass list-style query strings).
// ---------------------------------------------------------------------------

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

interface ReadCtxOpts {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  params?: Record<string, string>;
  search?: string; // e.g. "?limit=5&status=signed"
  headers?: Record<string, string>;
}
function fabricate(opts: ReadCtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});
  const url = new URL(
    `http://test.local/api/prescriptions${opts.search ?? ""}`,
  );

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "33333333-3333-3333-8333-333333333333",
        role: "doctor",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "44444444-4444-4444-8444-444444444444",
          membershipId: "55555555-5555-5555-8555-555555555555",
          tenantRole: "doctor",
        },
    },
    params: opts.params ?? {},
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

function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "11111111-1111-1111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-2222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-3333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-5555-8555-555555555555",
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
    signedAt: "2026-05-12T10:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(): PrescriptionItem {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: "11111111-1111-1111-8111-111111111111",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin 500mg",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 60,
    unit: "capsule",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
  };
}

/**
 * Service double that captures the inputs each method was called with
 * and returns the requested fake or throws the requested service error.
 */
function makeServiceDouble(opts: {
  page?: { items: Prescription[]; nextCursor: string | null };
  rx?: Prescription;
  items?: PrescriptionItem[];
  throwOn?: "list" | "getById" | "listItems";
  err?: PrescriptionServiceError;
} = {}) {
  const captured: {
    list?: { actor: PrescriptionActor; query: unknown };
    getById?: { actor: PrescriptionActor; id: string };
    listItems?: { actor: PrescriptionActor; id: string };
  } = {};

  const svc = {
    list: (actor: PrescriptionActor, query: unknown) => {
      captured.list = { actor, query };
      if (opts.throwOn === "list") return Promise.reject(opts.err);
      return Promise.resolve(
        opts.page ?? { items: [fakeRx()], nextCursor: null },
      );
    },
    getById: (actor: PrescriptionActor, id: string) => {
      captured.getById = { actor, id };
      if (opts.throwOn === "getById") return Promise.reject(opts.err);
      return Promise.resolve(opts.rx ?? fakeRx());
    },
    listItems: (actor: PrescriptionActor, id: string) => {
      captured.listItems = { actor, id };
      if (opts.throwOn === "listItems") return Promise.reject(opts.err);
      return Promise.resolve(opts.items ?? [fakeItem()]);
    },
  } as unknown as PrescriptionService;

  return { svc, captured };
}

// ---------------------------------------------------------------------------
// GET /api/prescriptions (list)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list — 200 + items + nextCursor on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble({
      page: { items: [fakeRx(), fakeRx({ id: "22222222-2222-1111-8111-222222222222" })], nextCursor: "next-cursor-123" },
    });
    const { ctx, captured: res } = fabricate({
      search: "?limit=2&status=signed&createdAfter=2026-01-01T00:00:00Z",
    });
    await listPrescriptionsHandler(svc)(ctx as never);

    assertEquals(res.status, 200);
    assertEquals(res.type, "json");
    const body = res.body as {
      items: Prescription[];
      nextCursor: string | null;
    };
    assertEquals(body.items.length, 2);
    assertEquals(body.nextCursor, "next-cursor-123");

    // Query params reach the service verbatim (parsing happens there).
    const query = captured.list?.query as Record<string, string | null>;
    assertEquals(query.limit, "2");
    assertEquals(query.status, "signed");
    assertEquals(query.createdAfter, "2026-01-01T00:00:00Z");
    assertEquals(query.cursor, null);
  },
});

Deno.test({
  ...testOpts,
  name: "list — 401 when no user is on ctx.state",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await listPrescriptionsHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "list — 401 when no active context (defence in depth)",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ activeContext: null });
    await listPrescriptionsHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "list — service 400 (invalid_status) surfaces as 400 with code",
  async fn() {
    const { svc } = makeServiceDouble({
      throwOn: "list",
      err: PrescriptionServiceError.badRequest(
        "invalid_status",
        "bad status",
      ),
    });
    const { ctx, captured: res } = fabricate({ search: "?status=foo" });
    await listPrescriptionsHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
    const body = res.body as { code: string };
    assertEquals(body.code, "invalid_status");
  },
});

Deno.test({
  ...testOpts,
  name: "list — service 403 (pharmacist) surfaces as 403 with stable code",
  async fn() {
    const { svc } = makeServiceDouble({
      throwOn: "list",
      err: PrescriptionServiceError.forbidden(
        "role_cannot_read_prescriptions",
        "This role is not allowed to read prescriptions.",
      ),
    });
    const { ctx, captured: res } = fabricate({
      user: { id: "11", role: "pharmacist" },
    });
    await listPrescriptionsHandler(svc)(ctx as never);
    assertEquals(res.status, 403);
    const body = res.body as { code: string };
    assertEquals(body.code, "role_cannot_read_prescriptions");
  },
});

Deno.test({
  ...testOpts,
  name:
    "list — actor is built from ctx.state.user.role + activeContext (not from query)",
  async fn() {
    const { svc, captured } = makeServiceDouble({
      page: { items: [], nextCursor: null },
    });
    const { ctx } = fabricate({
      user: { id: "user-X", role: "patient" },
      activeContext: {
        tenantId: "tenant-Y",
        membershipId: "memb-Z",
        tenantRole: "patient",
      },
      // Garbage `role=` in the query must be ignored.
      search: "?role=admin",
    });
    await listPrescriptionsHandler(svc)(ctx as never);

    const actor = captured.list?.actor;
    assertEquals(actor?.userId, "user-X");
    assertEquals(actor?.role, "patient");
    assertEquals(actor?.tenantId, "tenant-Y");
    assertEquals(actor?.membershipId, "memb-Z");
  },
});

// ---------------------------------------------------------------------------
// GET /api/prescriptions/:id
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "getById — 200 + prescription body on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble({ rx: fakeRx() });
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
    });
    await getPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { prescription: Prescription };
    assertEquals(body.prescription.id, "11111111-1111-1111-8111-111111111111");
    assertEquals(
      captured.getById?.id,
      "11111111-1111-1111-8111-111111111111",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "getById — 401 when no user",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await getPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name:
    "getById — service 404 (hidden / missing) surfaces as 404 with no leak",
  async fn() {
    const { svc } = makeServiceDouble({
      throwOn: "getById",
      err: PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription not found.",
      ),
    });
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
    });
    await getPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
    const body = res.body as { code: string };
    assertEquals(body.code, "prescription_not_found");
  },
});

Deno.test({
  ...testOpts,
  name: "getById — service 400 (bad UUID) surfaces as 400",
  async fn() {
    const { svc } = makeServiceDouble({
      throwOn: "getById",
      err: PrescriptionServiceError.badRequest(
        "invalid_uuid",
        "id is not a UUID",
      ),
    });
    const { ctx, captured: res } = fabricate({ params: { id: "not-a-uuid" } });
    await getPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
  },
});

// ---------------------------------------------------------------------------
// GET /api/prescriptions/:id/items
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "items — 200 + items array on happy path; forwards :id to service",
  async fn() {
    const { svc, captured } = makeServiceDouble({
      items: [fakeItem(), fakeItem()],
    });
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
    });
    await listPrescriptionItemsHandler(svc)(ctx as never);
    assertEquals(res.status, 200);
    const body = res.body as { items: PrescriptionItem[] };
    assertEquals(body.items.length, 2);
    assertEquals(
      captured.listItems?.id,
      "11111111-1111-1111-8111-111111111111",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "items — 401 when no user",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await listPrescriptionItemsHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name:
    "items — service 404 (parent not visible) surfaces as 404 with no leak",
  async fn() {
    const { svc } = makeServiceDouble({
      throwOn: "listItems",
      err: PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription not found.",
      ),
    });
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
    });
    await listPrescriptionItemsHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
  },
});
