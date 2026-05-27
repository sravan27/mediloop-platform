/**
 * Handler-level tests for the Phase 2 PR 1 prescription drafting routes.
 *
 * The handlers are exercised against a fabricated minimal Oak context
 * (no HTTP server, no Application). This lets us assert:
 *   - status codes for auth / validation / domain errors
 *   - request body parsing
 *   - that the route layer correctly extracts `ctx.state.user.id` +
 *     `ctx.state.activeContext.{tenantId, membershipId}` and hands the
 *     service a fully-resolved actor
 *
 * Role-guard behaviour is intentionally NOT tested here — the route uses
 * the global `requireRole` middleware, whose semantics are owned by the
 * auth module and tested there. Asserting on it again would duplicate
 * coverage and require a real Application.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  addItemHandler,
  createDraftHandler,
  updateDraftHandler,
  updateItemHandler,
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
// Helpers — fabricate just enough of Oak's context for the handlers.
// ---------------------------------------------------------------------------

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

interface CtxOpts {
  body?: unknown;
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  params?: Record<string, string>;
  headers?: Record<string, string>;
  /** When true, ctx.request.body().value rejects (simulates bad JSON). */
  bodyThrows?: boolean;
}
function fabricate(opts: CtxOpts) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };

  const requestHeaders = new Headers(opts.headers ?? {});

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: "33333333-3333-3333-8333-333333333333",
        role: "doctor",
      },
      activeContext: opts.activeContext === null ? undefined : opts.activeContext ?? {
        tenantId: "44444444-4444-4444-8444-444444444444",
        membershipId: "55555555-5555-5555-8555-555555555555",
        tenantRole: "doctor",
      },
    },
    params: opts.params ?? {},
    request: {
      ip: "127.0.0.1",
      headers: requestHeaders,
      body: () => ({
        value: opts.bodyThrows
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
 * Builds a service double that captures the actor + payload it was called
 * with and either returns a fake row or throws a specified error.
 */
function makeServiceDouble(opts: {
  rx?: Prescription;
  item?: PrescriptionItem;
  throwOn?: "createDraft" | "addItem" | "updateDraft" | "updateItem";
  err?: PrescriptionServiceError;
} = {}) {
  const captured: {
    createDraft?: { actor: PrescriptionActor; body: unknown };
    addItem?: { actor: PrescriptionActor; id: string; body: unknown };
    updateDraft?: { actor: PrescriptionActor; id: string; patch: unknown };
    updateItem?: {
      actor: PrescriptionActor;
      prescriptionId: string;
      itemId: string;
      body: unknown;
    };
  } = {};

  const svc = {
    createDraft: (actor: PrescriptionActor, body: unknown) => {
      captured.createDraft = { actor, body };
      if (opts.throwOn === "createDraft") return Promise.reject(opts.err);
      return Promise.resolve(opts.rx ?? fakeRx());
    },
    addItem: (
      actor: PrescriptionActor,
      id: string,
      body: unknown,
    ) => {
      captured.addItem = { actor, id, body };
      if (opts.throwOn === "addItem") return Promise.reject(opts.err);
      return Promise.resolve(opts.item ?? fakeItem());
    },
    updateDraft: (
      actor: PrescriptionActor,
      id: string,
      patch: unknown,
    ) => {
      captured.updateDraft = { actor, id, patch };
      if (opts.throwOn === "updateDraft") return Promise.reject(opts.err);
      return Promise.resolve(opts.rx ?? fakeRx());
    },
    updateItem: (
      actor: PrescriptionActor,
      prescriptionId: string,
      itemId: string,
      body: unknown,
    ) => {
      captured.updateItem = { actor, prescriptionId, itemId, body };
      if (opts.throwOn === "updateItem") return Promise.reject(opts.err);
      return Promise.resolve(opts.item ?? fakeItem());
    },
  } as unknown as PrescriptionService;

  return { svc, captured };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "createDraft route — 201 + prescription body on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const handler = createDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      body: {
        countryCode: "FR",
        patientId: "22222222-2222-2222-8222-222222222222",
        prescriptionType: "normal",
        recurrenceType: "one_off",
        clinicalContext: "Acute pharyngitis",
      },
    });

    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);

    assertEquals(res.status, 201);
    assertEquals(
      (res.body as { prescription: Prescription }).prescription.id,
      "11111111-1111-1111-8111-111111111111",
    );

    // Actor was hydrated from ctx.state.{user, activeContext}.
    assertEquals(
      captured.createDraft?.actor.userId,
      "33333333-3333-3333-8333-333333333333",
    );
    assertEquals(
      captured.createDraft?.actor.tenantId,
      "44444444-4444-4444-8444-444444444444",
    );
    assertEquals(
      captured.createDraft?.actor.membershipId,
      "55555555-5555-5555-8555-555555555555",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft route — 401 when ctx.state.user is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const handler = createDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      user: null,
      body: { countryCode: "FR" },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft route — 401 when ctx.state.activeContext is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const handler = createDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      activeContext: null,
      body: { countryCode: "FR" },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft route — service errors map to their HTTP status + code",
  async fn() {
    const err = PrescriptionServiceError.badRequest(
      "invalid_country_code",
      "countryCode must be FR or LU",
    );
    const { svc } = makeServiceDouble({ throwOn: "createDraft", err });
    const handler = createDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      body: {
        countryCode: "ZZ",
        patientId: "22222222-2222-2222-8222-222222222222",
        prescriptionType: "normal",
        recurrenceType: "one_off",
      },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 400);
    assertEquals((res.body as { code: string }).code, "invalid_country_code");
  },
});

Deno.test({
  ...testOpts,
  name: "createDraft route — 400 when JSON body cannot be parsed",
  async fn() {
    const { svc } = makeServiceDouble();
    const handler = createDraftHandler(svc);
    const { ctx, captured: res } = fabricate({ bodyThrows: true });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 400);
    assertEquals((res.body as { code: string }).code, "invalid_json");
  },
});

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:id/items
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "addItem route — 201 + item body on happy path; forwards :id",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const handler = addItemHandler(svc);
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
      body: {
        medicationCode: "3400930000000",
        medicationCodeSystem: "CIP",
        medicationName: "Amoxicillin 500mg",
        prescribedQuantity: 60,
        unit: "capsule",
      },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 201);
    assertEquals(
      (res.body as { item: PrescriptionItem }).item.id,
      "66666666-6666-4666-8666-666666666666",
    );
    assertEquals(captured.addItem?.id, "11111111-1111-1111-8111-111111111111");
  },
});

Deno.test({
  ...testOpts,
  name: "addItem route — service 409 (not editable) surfaces as 409",
  async fn() {
    const err = PrescriptionServiceError.conflict(
      "prescription_not_editable",
      "frozen",
    );
    const { svc } = makeServiceDouble({ throwOn: "addItem", err });
    const handler = addItemHandler(svc);
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
      body: {
        medicationCode: "X",
        medicationCodeSystem: "CIP",
        medicationName: "X",
        prescribedQuantity: 1,
        unit: "x",
      },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 409);
  },
});

Deno.test({
  ...testOpts,
  name: "addItem route — 401 when active context is missing",
  async fn() {
    const { svc } = makeServiceDouble();
    const handler = addItemHandler(svc);
    const { ctx, captured: res } = fabricate({
      activeContext: null,
      params: { id: "11111111-1111-1111-8111-111111111111" },
      body: {},
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 401);
  },
});

// ---------------------------------------------------------------------------
// PATCH /api/prescriptions/:id
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "updateDraft route — 200 + prescription body on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble({
      rx: fakeRx({ clinicalContext: "patched" }),
    });
    const handler = updateDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
      body: { clinicalContext: "patched" },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 200);
    assertEquals(
      (res.body as { prescription: Prescription }).prescription.clinicalContext,
      "patched",
    );
    assertEquals(
      captured.updateDraft?.id,
      "11111111-1111-1111-8111-111111111111",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "updateDraft route — service 404 (not found) surfaces as 404",
  async fn() {
    const err = PrescriptionServiceError.notFound(
      "prescription_not_found",
      "missing",
    );
    const { svc } = makeServiceDouble({ throwOn: "updateDraft", err });
    const handler = updateDraftHandler(svc);
    const { ctx, captured: res } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
      body: { clinicalContext: "x" },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 404);
  },
});

Deno.test({
  ...testOpts,
  name: "updateDraft route — actor extracted from ctx.state.activeContext (not body)",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const handler = updateDraftHandler(svc);
    const { ctx } = fabricate({
      params: { id: "11111111-1111-1111-8111-111111111111" },
      // Body tries to override identity — must be ignored.
      body: {
        tenantId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        membershipId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        clinicalContext: "x",
      },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(
      captured.updateDraft?.actor.tenantId,
      "44444444-4444-4444-8444-444444444444",
    );
    assertEquals(
      captured.updateDraft?.actor.membershipId,
      "55555555-5555-5555-8555-555555555555",
    );
  },
});

// ---------------------------------------------------------------------------
// PATCH /api/prescriptions/:id/items/:itemId
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "updateItem route — 200 + item body on happy path",
  async fn() {
    const { svc, captured } = makeServiceDouble();
    const handler = updateItemHandler(svc);
    const { ctx, captured: res } = fabricate({
      params: {
        id: "11111111-1111-1111-8111-111111111111",
        itemId: "66666666-6666-4666-8666-666666666666",
      },
      body: { prescribedQuantity: 42, unit: "tablet" },
    });
    // deno-lint-ignore no-explicit-any
    await handler(ctx as any);
    assertEquals(res.status, 200);
    assertEquals(
      (res.body as { item: PrescriptionItem }).item.id,
      "66666666-6666-4666-8666-666666666666",
    );
    assertEquals(
      captured.updateItem?.prescriptionId,
      "11111111-1111-1111-8111-111111111111",
    );
    assertEquals(
      captured.updateItem?.itemId,
      "66666666-6666-4666-8666-666666666666",
    );
  },
});
