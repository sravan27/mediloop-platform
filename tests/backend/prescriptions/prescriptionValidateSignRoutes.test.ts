/**
 * Phase 2 PR 2 — handler-level tests for the validate / sign routes.
 *
 * The handlers run against a fabricated minimal Oak context (no HTTP
 * server, no Application). Role-guard middleware (`requireRole`) is the
 * concern of `prescriptionRoutes.test.ts` (Phase 2 PR 1) — we test
 * only the handler bodies here.
 *
 * Coverage:
 *   - 200 happy path: returns `{ prescription }` with the updated status
 *   - 401 when ctx.state.user is missing
 *   - 401 when ctx.state.activeContext is missing
 *   - 409 surfaces from service (invalid status transition, no items,
 *     concurrent_status_change)
 *   - 404 surfaces from service (prescription_not_found)
 *   - 403 surfaces from service (tenant_mismatch / not_prescriber)
 *   - request id propagation to the error body
 *   - actor is built from ctx.state, not from path/query
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  signPrescriptionHandler,
  validatePrescriptionHandler,
} from "../../../backend/modules/prescriptions/routes/prescriptions.ts";
import {
  PrescriptionService,
  type PrescriptionActor,
} from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { Prescription } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Fabricated Oak context
// ---------------------------------------------------------------------------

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
}
function fabricate(opts: CtxOpts = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const requestHeaders = new Headers(opts.headers ?? {});
  const url = new URL(
    `http://test.local/api/prescriptions/${opts.params?.id ?? "X"}/validate`,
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
    params: opts.params ?? {
      id: "11111111-1111-4111-8111-111111111111",
    },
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
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-3333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-5555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "draft",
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
    signedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

interface ServiceDoubleOpts {
  validatedRx?: Prescription;
  signedRx?: Prescription;
  validateThrows?: PrescriptionServiceError;
  signThrows?: PrescriptionServiceError;
}

function makeServiceDouble(opts: ServiceDoubleOpts = {}): {
  svc: PrescriptionService;
  captured: {
    validate?: { actor: PrescriptionActor; id: string };
    sign?: { actor: PrescriptionActor; id: string };
  };
} {
  const captured: ReturnType<typeof makeServiceDouble>["captured"] = {};

  const svc = {
    validate: (actor: PrescriptionActor, id: string) => {
      captured.validate = { actor, id };
      if (opts.validateThrows) return Promise.reject(opts.validateThrows);
      return Promise.resolve(
        opts.validatedRx ?? fakeRx({ status: "clinically_validated" }),
      );
    },
    sign: (actor: PrescriptionActor, id: string) => {
      captured.sign = { actor, id };
      if (opts.signThrows) return Promise.reject(opts.signThrows);
      return Promise.resolve(
        opts.signedRx ??
          fakeRx({
            status: "signed",
            signedAt: "2026-05-13T12:00:00.000Z",
          }),
      );
    },
  } as unknown as PrescriptionService;

  return { svc, captured };
}

// ---------------------------------------------------------------------------
// validate
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "validate handler — 200 with updated prescription on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate();
    await validatePrescriptionHandler(svc)(ctx as never);

    assertEquals(res.status, 200);
    assertEquals(res.type, "json");
    const body = res.body as { prescription: Prescription };
    assertEquals(body.prescription.status, "clinically_validated");

    assertEquals(captured.validate?.id, "11111111-1111-4111-8111-111111111111");
    assertEquals(captured.validate?.actor.role, "doctor");
    assertEquals(
      captured.validate?.actor.tenantId,
      "44444444-4444-4444-8444-444444444444",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "validate handler — 401 when user is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "validate handler — 401 when active context is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ activeContext: null });
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name:
    "validate handler — 409 invalid_status_transition is surfaced with its code",
  async fn() {
    const { svc } = makeServiceDouble({
      validateThrows: PrescriptionServiceError.conflict(
        "invalid_status_transition",
        "Cannot validate from clinically_validated",
        { currentStatus: "clinically_validated" },
      ),
    });
    const { ctx, captured: res } = fabricate();
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as { code: string; details?: { currentStatus: string } };
    assertEquals(body.code, "invalid_status_transition");
    assertEquals(body.details?.currentStatus, "clinically_validated");
  },
});

Deno.test({
  ...testOpts,
  name:
    "validate handler — 409 no_items_to_validate surfaces as 409 with code",
  async fn() {
    const { svc } = makeServiceDouble({
      validateThrows: PrescriptionServiceError.conflict(
        "no_items_to_validate",
        "no items",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    assertEquals((res.body as { code: string }).code, "no_items_to_validate");
  },
});

Deno.test({
  ...testOpts,
  name:
    "validate handler — 403 tenant_mismatch is faithfully passed through",
  async fn() {
    const { svc } = makeServiceDouble({
      validateThrows: PrescriptionServiceError.forbidden(
        "tenant_mismatch",
        "wrong tenant",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 403);
    assertEquals((res.body as { code: string }).code, "tenant_mismatch");
  },
});

Deno.test({
  ...testOpts,
  name: "validate handler — 404 when prescription does not exist",
  async fn() {
    const { svc } = makeServiceDouble({
      validateThrows: PrescriptionServiceError.notFound(
        "prescription_not_found",
        "missing",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await validatePrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
    assertEquals(
      (res.body as { code: string }).code,
      "prescription_not_found",
    );
  },
});

// ---------------------------------------------------------------------------
// sign
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "sign handler — 200 with signed prescription on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx, captured: res } = fabricate();
    await signPrescriptionHandler(svc)(ctx as never);

    assertEquals(res.status, 200);
    const body = res.body as { prescription: Prescription };
    assertEquals(body.prescription.status, "signed");
    assertEquals(body.prescription.signedAt, "2026-05-13T12:00:00.000Z");

    assertEquals(captured.sign?.id, "11111111-1111-4111-8111-111111111111");
    assertEquals(captured.sign?.actor.role, "doctor");
  },
});

Deno.test({
  ...testOpts,
  name: "sign handler — 401 when user is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ user: null });
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "sign handler — 401 when active context is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const { ctx, captured: res } = fabricate({ activeContext: null });
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign handler — 409 invalid_status_transition (must be clinically_validated)",
  async fn() {
    const { svc } = makeServiceDouble({
      signThrows: PrescriptionServiceError.conflict(
        "invalid_status_transition",
        "must be clinically_validated",
        { currentStatus: "draft", expectedStatus: "clinically_validated" },
      ),
    });
    const { ctx, captured: res } = fabricate();
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    const body = res.body as {
      code: string;
      details?: { expectedStatus: string };
    };
    assertEquals(body.code, "invalid_status_transition");
    assertEquals(body.details?.expectedStatus, "clinically_validated");
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign handler — 409 concurrent_status_change pass-through",
  async fn() {
    const { svc } = makeServiceDouble({
      signThrows: PrescriptionServiceError.conflict(
        "concurrent_status_change",
        "race",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    assertEquals(
      (res.body as { code: string }).code,
      "concurrent_status_change",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "sign handler — 403 not_prescriber surfaces faithfully",
  async fn() {
    const { svc } = makeServiceDouble({
      signThrows: PrescriptionServiceError.forbidden(
        "not_prescriber",
        "different prescriber",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 403);
    assertEquals((res.body as { code: string }).code, "not_prescriber");
  },
});

Deno.test({
  ...testOpts,
  name: "sign handler — 404 prescription_not_found surfaces",
  async fn() {
    const { svc } = makeServiceDouble({
      signThrows: PrescriptionServiceError.notFound(
        "prescription_not_found",
        "missing",
      ),
    });
    const { ctx, captured: res } = fabricate();
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 404);
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign handler — request id from response headers is echoed back on error",
  async fn() {
    const { svc } = makeServiceDouble({
      signThrows: PrescriptionServiceError.conflict(
        "invalid_status_transition",
        "x",
      ),
    });
    const { ctx, captured: res } = fabricate();
    // Simulate upstream request-id middleware writing the header before us.
    ctx.response.headers.set("X-Request-Id", "req-abc-123");

    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(res.status, 409);
    assertEquals(
      (res.body as { requestId?: string }).requestId,
      "req-abc-123",
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "sign handler — actor is built from ctx.state, not path/query/headers",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const { ctx } = fabricate({
      user: { id: "real-user", role: "veterinarian" },
      activeContext: {
        tenantId: "real-tenant",
        membershipId: "real-memb",
        tenantRole: "veterinarian",
      },
      // These would-be-spoof headers must NOT influence the actor.
      headers: { "x-user-id": "spoofed", "x-tenant-id": "spoofed" },
    });
    await signPrescriptionHandler(svc)(ctx as never);
    assertEquals(captured.sign?.actor.userId, "real-user");
    assertEquals(captured.sign?.actor.role, "veterinarian");
    assertEquals(captured.sign?.actor.tenantId, "real-tenant");
    assertEquals(captured.sign?.actor.membershipId, "real-memb");
  },
});
