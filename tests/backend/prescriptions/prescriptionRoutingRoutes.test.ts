/**
 * Phase 2 PR 3 — handler-level tests for
 * `POST /api/prescriptions/:id/route-to-pharmacy`.
 *
 * Mirrors the prescriptionValidateSignRoutes test style — fabricated
 * minimal Oak context, no real server. Role-guard middleware lives
 * one layer up and is covered by the prescriptionRoutes integration
 * test; we test the handler body here.
 *
 * Coverage:
 *   - 201 happy path with explicit pharmacyTenantId body
 *   - 201 happy path with no body (default-pharmacy fallback)
 *   - 401 when ctx.state.user is missing
 *   - 401 when activeContext is missing
 *   - 400 invalid_json on malformed JSON body
 *   - 400 no_pharmacy_selected surfaced from service
 *   - 403 not_patient_of_prescription surfaced from service
 *   - 404 prescription_not_found surfaced from service
 *   - 409 prescription_not_signed surfaced from service
 *   - 409 already_routed_to_pharmacy surfaced from service
 *   - actor.userId / role / tenantId are sourced from ctx.state
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { routeToPharmacyHandler } from "../../../backend/modules/prescriptions/routes/prescriptions.ts";
import { PrescriptionRoutingService } from "../../../backend/modules/prescriptions/services/prescriptionRoutingService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  PharmacyInboxItem,
  RouteToPharmacyBody,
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
  /** When true, body access throws (simulates malformed JSON). */
  jsonBodyThrows?: boolean;
  /** Skip content-type / content-length so handler treats body as empty. */
  omitJsonContent?: boolean;
}
function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});

  // Default to "json body present" unless the caller opts out — mirrors
  // a typical POST request from the client.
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
    `http://test.local/api/prescriptions/${opts.params?.id ?? "X"}/route-to-pharmacy`,
  );

  const bodyFn = ({ type }: { type: string }) => {
    if (type !== "json") throw new Error("only json supported in fabricate");
    if (opts.jsonBodyThrows) {
      return {
        get value(): Promise<unknown> {
          return Promise.reject(new Error("bad json"));
        },
      };
    }
    return { value: Promise.resolve(opts.jsonBody ?? {}) };
  };

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "22222222-2222-4222-8222-222222222222",
        role: "patient",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "44444444-4444-4444-8444-444444444444",
          membershipId: "55555555-5555-5555-8555-555555555555",
          tenantRole: "patient",
        },
    },
    params: opts.params ?? {
      id: "11111111-1111-4111-8111-111111111111",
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
    routedByMembershipId: "55555555-5555-5555-8555-555555555555",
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

interface ServiceDoubleOpts {
  inbox?: PharmacyInboxItem;
  throws?: PrescriptionServiceError;
}

function makeServiceDouble(opts: ServiceDoubleOpts = {}): {
  svc: PrescriptionRoutingService;
  captured: {
    route?: {
      actor: PrescriptionActor;
      prescriptionId: string;
      body: RouteToPharmacyBody;
    };
  };
} {
  const captured: ReturnType<typeof makeServiceDouble>["captured"] = {};
  const svc = {
    routeToPharmacy: (
      actor: PrescriptionActor,
      prescriptionId: string,
      body: RouteToPharmacyBody,
    ) => {
      captured.route = { actor, prescriptionId, body };
      if (opts.throws) return Promise.reject(opts.throws);
      return Promise.resolve(opts.inbox ?? fakeInbox());
    },
  } as unknown as PrescriptionRoutingService;
  return { svc, captured };
}

// ---------------------------------------------------------------------------
// 201 happy path — explicit body override
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 201 with the new inbox row when body specifies pharmacyTenantId",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({
      jsonBody: { pharmacyTenantId: "66666666-6666-4666-8666-666666666666" },
    });
    await routeToPharmacyHandler(svc)(ctx as never);

    assertEquals(res.status, 201);
    assertEquals(res.type, "json");
    const body = res.body as { inbox: PharmacyInboxItem };
    assertEquals(body.inbox.id, "99999999-9999-4999-8999-999999999999");

    assertEquals(
      captured.route?.body.pharmacyTenantId,
      "66666666-6666-4666-8666-666666666666",
    );
    assertEquals(
      captured.route?.prescriptionId,
      "11111111-1111-4111-8111-111111111111",
    );
    assertEquals(captured.route?.actor.role, "patient");
    assertEquals(
      captured.route?.actor.userId,
      "22222222-2222-4222-8222-222222222222",
    );
  },
});

// ---------------------------------------------------------------------------
// 201 happy path — no body (default-pharmacy fallback)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 201 when no body sent (content-length 0); body.pharmacyTenantId is null",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ omitJsonContent: true });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 201);
    assertEquals(captured.route?.body.pharmacyTenantId, null);
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 201 with empty JSON body {}; pharmacyTenantId is null",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 201);
    assertEquals(captured.route?.body.pharmacyTenantId, null);
  },
});

// ---------------------------------------------------------------------------
// 401 / 400 failure modes
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "routeToPharmacy handler — 401 when user is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy handler — 401 when active context is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ activeContext: null });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy handler — 400 invalid_json on malformed body",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ jsonBodyThrows: true });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
    const body = res.body as { code: string };
    assertEquals(body.code, "invalid_json");
  },
});

// ---------------------------------------------------------------------------
// Service-error surfacing
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 400 no_pharmacy_selected is surfaced with its code",
  async fn() {
    const { svc } = makeServiceDouble({
      throws: PrescriptionServiceError.badRequest(
        "no_pharmacy_selected",
        "No pharmacy was selected.",
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 400);
    const body = res.body as { code: string };
    assertEquals(body.code, "no_pharmacy_selected");
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 403 not_patient_of_prescription is surfaced",
  async fn() {
    const { svc } = makeServiceDouble({
      throws: PrescriptionServiceError.forbidden(
        "not_patient_of_prescription",
        "Only the patient on the prescription may route it.",
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 403);
    const body = res.body as { code: string };
    assertEquals(body.code, "not_patient_of_prescription");
  },
});

Deno.test({
  ...testOpts,
  name: "routeToPharmacy handler — 404 prescription_not_found is surfaced",
  async fn() {
    const { svc } = makeServiceDouble({
      throws: PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Prescription does not exist.",
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
    const body = res.body as { code: string };
    assertEquals(body.code, "prescription_not_found");
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 409 prescription_not_signed includes currentStatus detail",
  async fn() {
    const { svc } = makeServiceDouble({
      throws: PrescriptionServiceError.conflict(
        "prescription_not_signed",
        "Only signed prescriptions may be routed.",
        { currentStatus: "draft", expectedStatus: "signed" },
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as {
      code: string;
      details?: { currentStatus: string };
    };
    assertEquals(body.code, "prescription_not_signed");
    assertEquals(body.details?.currentStatus, "draft");
  },
});

Deno.test({
  ...testOpts,
  name:
    "routeToPharmacy handler — 409 already_routed_to_pharmacy is surfaced",
  async fn() {
    const { svc } = makeServiceDouble({
      throws: PrescriptionServiceError.conflict(
        "already_routed_to_pharmacy",
        "Already routed.",
      ),
    });
    const { ctx, captured: res } = fabricate({ jsonBody: {} });
    await routeToPharmacyHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as { code: string };
    assertEquals(body.code, "already_routed_to_pharmacy");
  },
});
