/**
 * Frontend / Backend PR 9 — dose-confirmation route + service tests.
 *
 *   POST /api/adherence/dose-confirmations
 *   GET  /api/adherence/plans/:planId/dose-confirmations
 *
 * Coverage matrix
 * ---------------
 *   - Auth: 401 when no user.
 *   - Plan visibility: patient (own / other), doctor in tenant / other
 *     tenant, superadmin override. All misses collapse to 404
 *     `plan_not_found` to avoid existence leaks.
 *   - Role guard at the service layer:
 *       - patient is the only role that can WRITE.
 *       - patient + doctor + veterinarian + superadmin can READ.
 *       - pharmacist / delivery_provider are blocked.
 *   - Body validation: missing/unknown action, missing plan id,
 *     bad note shape, invalid timestamps, no `no_response` from
 *     the wire.
 *   - Side-effect invariants:
 *       - No outbox events emitted (Phase B does not stream dose
 *         confirmations).
 *       - No snapshot is computed/persisted (so `adherence_score`
 *         cannot change).
 *   - List clamping: default 50, ?limit=500 → 200, garbage → 50.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  createDoseConfirmationHandler,
  listDoseConfirmationsHandler,
} from "../../../backend/modules/adherence/routes/doseConfirmations.ts";
import { DoseConfirmationService } from "../../../backend/modules/adherence/services/doseConfirmationService.ts";
import type {
  CreateDoseConfirmation,
  DoseConfirmation,
} from "../../../backend/modules/adherence/types/index.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "ee555555-eeee-4eee-8eee-eeeeeeeeeeee";
const PRESCRIPTION_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const PRESCRIBER_TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "77777777-7777-4777-8777-777777777777";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const DOCTOR_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?:
    | { tenantId: string; membershipId: string; tenantRole?: string }
    | null;
  params?: Record<string, string>;
  searchParams?: Record<string, string>;
  body?: unknown;
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/adherence/plans/${PLAN_ID}/dose-confirmations`,
  );
  for (const [k, v] of Object.entries(opts.searchParams ?? {})) {
    url.searchParams.set(k, v);
  }

  const hasBody = opts.body !== undefined;
  const reqHeaders = new Headers();
  if (hasBody) reqHeaders.set("content-length", "1");

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: PATIENT_ID,
        role: "patient",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: "personal-health",
          membershipId: "personal",
        },
    },
    params: opts.params ?? { planId: PLAN_ID },
    request: {
      ip: "127.0.0.1",
      headers: reqHeaders,
      url,
      body(_opts: { type: "json" }) {
        return {
          value: Promise.resolve(opts.body),
        };
      },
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

function fakePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: PRESCRIPTION_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "monthly",
    cycleDays: null,
    totalAllowedRefills: 6,
    refillsUsed: 2,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-06-01",
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    notes: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

function fakePrescription(
  overrides: Partial<Prescription> = {},
): Prescription {
  return {
    id: PRESCRIPTION_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: DOCTOR_ID,
    professionalTenantId: PRESCRIBER_TENANT,
    createdByMembershipId: "mem-1",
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
    signedAt: "2026-05-01T00:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeRow(
  overrides: Partial<DoseConfirmation> = {},
): DoseConfirmation {
  return {
    id: "dc111111-1111-4111-8111-111111111111",
    recurringPlanId: PLAN_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    animalId: null,
    scheduledAt: null,
    confirmedAt: "2026-05-14T18:00:00.000Z",
    action: "taken",
    note: null,
    source: "patient_app",
    createdAt: "2026-05-14T18:00:00.000Z",
    ...overrides,
  };
}

interface StubOpts {
  plan?: RecurringPrescriptionPlan | null;
  prescription?: Prescription | null;
  /** When undefined, list returns [fakeRow()]. */
  list?: DoseConfirmation[];
  /** Spy: was `create` called? */
  rejectCreate?: boolean;
}

interface StubHandle {
  createCalls: CreateDoseConfirmation[];
  listLimits: Array<number | undefined>;
}

function buildService(opts: StubOpts, handle: StubHandle): DoseConfirmationService {
  const plan = opts.plan === undefined ? fakePlan() : opts.plan;
  const prescription = opts.prescription === undefined
    ? fakePrescription()
    : opts.prescription;
  const list = opts.list ?? [fakeRow()];

  const planRepo = {
    findById: (_id: string) => Promise.resolve(plan),
  };
  const rxRepo = {
    findById: (_id: string) => Promise.resolve(prescription),
  };
  const doseRepo = {
    create: (input: CreateDoseConfirmation) => {
      handle.createCalls.push(input);
      if (opts.rejectCreate) {
        throw new Error("create should NOT have been called");
      }
      return Promise.resolve(
        fakeRow({
          recurringPlanId: input.recurringPlanId,
          prescriptionItemId: input.prescriptionItemId,
          patientId: input.patientId,
          action: input.action,
          note: input.note,
          scheduledAt: input.scheduledAt,
          confirmedAt: input.confirmedAt,
          source: input.source,
        }),
      );
    },
    listForPlan: (
      _planId: string,
      options: { limit?: number } = {},
    ) => {
      handle.listLimits.push(options.limit);
      return Promise.resolve(list);
    },
  };

  return new DoseConfirmationService({
    // deno-lint-ignore no-explicit-any
    planRepo: planRepo as any,
    // deno-lint-ignore no-explicit-any
    rxRepo: rxRepo as any,
    // deno-lint-ignore no-explicit-any
    doseRepo: doseRepo as any,
    now: () => new Date("2026-05-14T18:00:00.000Z"),
  });
}

function withService<T>(
  opts: StubOpts,
  body: (svc: DoseConfirmationService, handle: StubHandle) => Promise<T>,
): Promise<T> {
  const handle: StubHandle = { createCalls: [], listLimits: [] };
  const svc = buildService(opts, handle);
  return body(svc, handle);
}

// ---------------------------------------------------------------------------
// AUTH
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm create — 401 when no user",
  async fn() {
    await withService({}, async (svc) => {
      const { ctx, captured } = fabricate({
        user: null,
        body: { recurringPlanId: PLAN_ID, action: "taken" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 401);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — 401 when no user",
  async fn() {
    await withService({}, async (svc) => {
      const { ctx, captured } = fabricate({ user: null });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(captured.status, 401);
    });
  },
});

// ---------------------------------------------------------------------------
// HAPPY PATH — patient writes own plan
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm create — patient writes own plan: 201, source forced to patient_app",
  async fn() {
    await withService({}, async (svc, handle) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: {
          recurringPlanId: PLAN_ID,
          action: "taken",
          note: "felt fine",
        },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 201);
      const body = captured.body as { doseConfirmation: DoseConfirmation };
      assertEquals(body.doseConfirmation.action, "taken");
      assertEquals(body.doseConfirmation.note, "felt fine");
      assertEquals(body.doseConfirmation.source, "patient_app");
      // The service must resolve item/patient/animal from the plan,
      // not from the wire — patients can't cross-reference another
      // plan's item.
      assertEquals(handle.createCalls.length, 1);
      const inserted = handle.createCalls[0];
      assertEquals(inserted.prescriptionItemId, ITEM_ID);
      assertEquals(inserted.patientId, PATIENT_ID);
      assertEquals(inserted.source, "patient_app");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — defaults confirmedAt to now when omitted",
  async fn() {
    await withService({}, async (svc, handle) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "taken" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 201);
      assertEquals(
        handle.createCalls[0].confirmedAt,
        "2026-05-14T18:00:00.000Z",
      );
      assertEquals(handle.createCalls[0].scheduledAt, null);
    });
  },
});

// ---------------------------------------------------------------------------
// CROSS-PATIENT WRITE — 404 plan_not_found (no leak)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm create — patient writing OTHER patient's plan: 404 plan_not_found",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: OTHER_PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "taken" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "plan_not_found");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — plan does not exist: 404 plan_not_found",
  async fn() {
    await withService({ plan: null, rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "taken" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "plan_not_found");
    });
  },
});

// ---------------------------------------------------------------------------
// NON-PATIENT WRITERS — 403 role_cannot_log_dose
// ---------------------------------------------------------------------------

for (
  const role of [
    "doctor",
    "veterinarian",
    "pharmacist",
    "delivery_provider",
    "superadmin",
  ] as const
) {
  Deno.test({
    ...testOpts,
    name: `dose-confirm create — role=${role} blocked at service: 403 role_cannot_log_dose`,
    async fn() {
      await withService({ rejectCreate: true }, async (svc) => {
        const { ctx, captured } = fabricate({
          user: { id: "user-x", role },
          activeContext: {
            tenantId: role === "doctor" ? PRESCRIBER_TENANT : "other",
            membershipId: "m",
          },
          body: { recurringPlanId: PLAN_ID, action: "taken" },
        });
        // deno-lint-ignore no-explicit-any
        await createDoseConfirmationHandler(svc)(ctx as any);
        assertEquals(captured.status, 403);
        const body = captured.body as { code: string };
        assertEquals(body.code, "role_cannot_log_dose");
      });
    },
  });
}

// ---------------------------------------------------------------------------
// BODY VALIDATION
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm create — missing planId: 400 missing_plan_id",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { action: "taken" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "missing_plan_id");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — unknown action: 400 invalid_action",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "lol" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "invalid_action");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — `no_response` is NOT accepted from the wire",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        // `no_response` is allowed in the DB enum but reserved for
        // the future Phase-C cron sweep, NOT for direct patient
        // submissions.
        body: { recurringPlanId: PLAN_ID, action: "no_response" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "invalid_action");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — empty note string: 400 invalid_note",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "taken", note: "   " },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "invalid_note");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — invalid scheduledAt: 400 invalid_scheduled_at",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: {
          recurringPlanId: PLAN_ID,
          action: "taken",
          scheduledAt: "yesterday-ish",
        },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "invalid_scheduled_at");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm create — non-active plan still accepts: 201",
  async fn() {
    // A paused / ended plan should still accept "I still took it"
    // logs — we don't want to silently drop patient signal.
    await withService(
      { plan: fakePlan({ status: "paused" }) },
      async (svc, handle) => {
        const { ctx, captured } = fabricate({
          user: { id: PATIENT_ID, role: "patient" },
          body: { recurringPlanId: PLAN_ID, action: "taken" },
        });
        // deno-lint-ignore no-explicit-any
        await createDoseConfirmationHandler(svc)(ctx as any);
        assertEquals(captured.status, 201);
        assertEquals(handle.createCalls.length, 1);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// LIST — visibility matrix
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm list — patient owns plan: 200 + rows",
  async fn() {
    await withService({}, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(captured.status, 200);
      const body = captured.body as { doseConfirmations: DoseConfirmation[] };
      assertEquals(body.doseConfirmations.length, 1);
      assertEquals(body.doseConfirmations[0].patientId, PATIENT_ID);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — doctor in prescription's tenant: 200",
  async fn() {
    await withService({}, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: DOCTOR_ID, role: "doctor" },
        activeContext: { tenantId: PRESCRIBER_TENANT, membershipId: "m" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(captured.status, 200);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — doctor in OTHER tenant: 404 (no leak)",
  async fn() {
    await withService(
      {
        prescription: fakePrescription({
          professionalTenantId: OTHER_TENANT,
        }),
      },
      async (svc) => {
        const { ctx, captured } = fabricate({
          user: { id: DOCTOR_ID, role: "doctor" },
          activeContext: { tenantId: PRESCRIBER_TENANT, membershipId: "m" },
        });
        // deno-lint-ignore no-explicit-any
        await listDoseConfirmationsHandler(svc)(ctx as any);
        assertEquals(captured.status, 404);
        const body = captured.body as { code: string };
        assertEquals(body.code, "plan_not_found");
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — other patient: 404 (no leak)",
  async fn() {
    await withService({}, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: OTHER_PATIENT_ID, role: "patient" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "plan_not_found");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — superadmin reads any plan: 200",
  async fn() {
    await withService(
      {
        prescription: fakePrescription({
          professionalTenantId: OTHER_TENANT,
        }),
      },
      async (svc) => {
        const { ctx, captured } = fabricate({
          user: { id: "0000", role: "superadmin" },
          activeContext: { tenantId: "platform", membershipId: "platform-m" },
        });
        // deno-lint-ignore no-explicit-any
        await listDoseConfirmationsHandler(svc)(ctx as any);
        assertEquals(captured.status, 200);
      },
    );
  },
});

// Pharmacist + delivery_provider are blocked by the route guard
// in production; we still assert the service blocks them as
// belt-and-braces — even if the guard ever regresses, the
// service must refuse to disclose the timeline.
for (
  const role of ["pharmacist", "delivery_provider"] as const
) {
  Deno.test({
    ...testOpts,
    name:
      `dose-confirm list — role=${role} cannot read (service-layer block)`,
    async fn() {
      await withService({}, async (svc) => {
        const { ctx, captured } = fabricate({
          user: { id: "user-x", role },
          activeContext: { tenantId: "any", membershipId: "m" },
        });
        // deno-lint-ignore no-explicit-any
        await listDoseConfirmationsHandler(svc)(ctx as any);
        assertEquals(captured.status, 404);
      });
    },
  });
}

// ---------------------------------------------------------------------------
// LIST — limit clamping
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm list — default limit 50",
  async fn() {
    await withService({}, async (svc, handle) => {
      const { ctx } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(handle.listLimits[0], 50);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — ?limit=999 clamped to 200",
  async fn() {
    await withService({}, async (svc, handle) => {
      const { ctx } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        searchParams: { limit: "999" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(handle.listLimits[0], 200);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "dose-confirm list — ?limit=garbage falls back to 50",
  async fn() {
    await withService({}, async (svc, handle) => {
      const { ctx } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        searchParams: { limit: "xxx" },
      });
      // deno-lint-ignore no-explicit-any
      await listDoseConfirmationsHandler(svc)(ctx as any);
      assertEquals(handle.listLimits[0], 50);
    });
  },
});

// ---------------------------------------------------------------------------
// SIDE-EFFECT INVARIANTS — no outbox, no snapshot recompute
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "dose-confirm create — does NOT call outbox or snapshot repositories (no score change)",
  async fn() {
    // The service is constructed with ONLY the three repositories
    // it needs: plan, rx, dose. If a future change added an outbox
    // dependency or recomputed a snapshot, this test would fail at
    // construction time (missing dep) or at the call-site spy.
    await withService({}, async (svc, handle) => {
      const { ctx } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        body: { recurringPlanId: PLAN_ID, action: "side_effect" },
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(handle.createCalls.length, 1);
      // No other repos are wired in — if we ever start emitting
      // outbox events from this path, the next contributor will
      // have to extend the service deps + this test in lockstep.
    });
  },
});

// ---------------------------------------------------------------------------
// BODY/JSON parsing
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "dose-confirm create — empty body: 400 missing_plan_id (not 500)",
  async fn() {
    await withService({ rejectCreate: true }, async (svc) => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        // no body
      });
      // deno-lint-ignore no-explicit-any
      await createDoseConfirmationHandler(svc)(ctx as any);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "missing_plan_id");
    });
  },
});
