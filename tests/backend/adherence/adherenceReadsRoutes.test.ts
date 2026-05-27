/**
 * Frontend PR 3 — handler-level tests for the adherence read routes:
 *
 *   GET /api/adherence/plans/:planId/latest
 *   GET /api/adherence/plans/:planId/snapshots
 *
 * Both share the same `resolvePlanForActor` visibility check, so the
 * tests cover:
 *
 *   - 401 when no user
 *   - plan_not_found 404 when the plan id doesn't exist
 *   - plan_not_found 404 for a patient who isn't the plan owner
 *   - plan_not_found 404 for a doctor in a different tenant
 *   - 200 happy paths for patient + same-tenant doctor + superadmin
 *   - `latest` returns `{ snapshot: null }` when none exists
 *   - `snapshots` clamps `?limit` to [1, 50] and falls back to 10
 *     on garbage input
 *
 * Repo singletons stubbed in the same idempotent pattern as PR 1 / 2.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getLatestSnapshotHandler,
  listSnapshotsHandler,
} from "../../../backend/modules/adherence/routes/adherenceReads.ts";
import { adherenceSnapshotRepository } from "../../../backend/modules/adherence/repositories/adherenceSnapshotRepository.ts";
import { recurringPlanRepository } from "../../../backend/modules/prescriptions/repositories/recurringPlanRepository.ts";
import { prescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import type { AdherenceSnapshot } from "../../../backend/modules/adherence/types/index.ts";
import type {
  Prescription,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "ee555555-eeee-4eee-8eee-eeeeeeeeeeee";
const PRESCRIPTION_ID = "55555555-5555-4555-8555-555555555555";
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
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(
    `http://test.local/api/adherence/plans/${PLAN_ID}/latest`,
  );
  for (const [k, v] of Object.entries(opts.searchParams ?? {})) {
    url.searchParams.set(k, v);
  }

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: DOCTOR_ID,
        role: "doctor",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: PRESCRIBER_TENANT,
          membershipId: "mem-1",
          tenantRole: "doctor",
        },
    },
    params: opts.params ?? { planId: PLAN_ID },
    request: { ip: "127.0.0.1", headers: new Headers(), url },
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
    prescriptionItemId: "66666666-6666-4666-8666-666666666666",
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

function fakeSnapshot(
  overrides: Partial<AdherenceSnapshot> = {},
): AdherenceSnapshot {
  return {
    id: "ss111111-1111-4111-8111-111111111111",
    recurringPlanId: PLAN_ID,
    prescriptionId: PRESCRIPTION_ID,
    prescriptionItemId: "66666666-6666-4666-8666-666666666666",
    patientId: PATIENT_ID,
    animalId: null,
    triggeredByEvent: "delivery.completed",
    triggeredByOutboxId: null,
    consecutiveLowCycles: 0,
    refillTimingScore: 92,
    refillCompletionScore: 100,
    doseConfirmationScore: null,
    clinicalSignalScore: null,
    adherenceScore: 96,
    adherenceRiskLevel: "green",
    componentsJson: {
      componentsPresent: ["timing", "completion"],
      components: {
        timing: {
          expectedDaysSupply: 30,
          actualDaysBetweenRefills: 32,
          ratio: 30 / 32,
          rawScore: 93.75,
          normalisedScore: 92,
          classification: "normal",
        },
        completion: {
          completedRefills: 1,
          expectedRefills: 1,
          rawScore: 100,
          normalisedScore: 100,
        },
      },
      weightsApplied: { timing: 0.4, completion: 0.6 },
    },
    isPrn: false,
    severeRiskTriggered: false,
    windowStartDate: "2026-04-01",
    windowEndDate: "2026-05-01",
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

interface StubOpts {
  plan?: RecurringPrescriptionPlan | null;
  prescription?: Prescription | null;
  latest?: AdherenceSnapshot | null;
  list?: AdherenceSnapshot[];
}

interface StubHandle {
  /** Last `limit` value the handler passed to `listForPlan`. */
  getListLimit: () => number | undefined;
}

function withStubs<T>(
  opts: StubOpts,
  body: (handle: StubHandle) => Promise<T>,
): Promise<T> {
  const origFindPlan = recurringPlanRepository.findById.bind(
    recurringPlanRepository,
  );
  const origFindRx = prescriptionRepository.findById.bind(
    prescriptionRepository,
  );
  const origLatest = adherenceSnapshotRepository.latestForPlan.bind(
    adherenceSnapshotRepository,
  );
  const origList = adherenceSnapshotRepository.listForPlan.bind(
    adherenceSnapshotRepository,
  );

  let listLimit: number | undefined;

  (recurringPlanRepository as unknown as { findById: typeof origFindPlan })
    .findById = (_id: string) =>
      Promise.resolve(opts.plan === undefined ? fakePlan() : opts.plan);
  (prescriptionRepository as unknown as { findById: typeof origFindRx })
    .findById = (_id: string) =>
      Promise.resolve(
        opts.prescription === undefined ? fakePrescription() : opts.prescription,
      );
  (adherenceSnapshotRepository as unknown as {
    latestForPlan: typeof origLatest;
  }).latestForPlan = (_id: string) =>
    Promise.resolve(opts.latest === undefined ? fakeSnapshot() : opts.latest);
  (adherenceSnapshotRepository as unknown as {
    listForPlan: typeof origList;
  }).listForPlan = (_id: string, options: { limit?: number } = {}) => {
    listLimit = options.limit;
    return Promise.resolve(opts.list ?? [fakeSnapshot()]);
  };

  const handle: StubHandle = { getListLimit: () => listLimit };
  return body(handle).finally(() => {
    (recurringPlanRepository as unknown as { findById: typeof origFindPlan })
      .findById = origFindPlan;
    (prescriptionRepository as unknown as { findById: typeof origFindRx })
      .findById = origFindRx;
    (adherenceSnapshotRepository as unknown as {
      latestForPlan: typeof origLatest;
    }).latestForPlan = origLatest;
    (adherenceSnapshotRepository as unknown as {
      listForPlan: typeof origList;
    }).listForPlan = origList;
  });
}

// ---------------------------------------------------------------------------
// Auth + plan not found
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-latest — 401 when no user",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({ user: null });
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 401);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "adherence-latest — plan not found: 404 plan_not_found",
  async fn() {
    await withStubs({ plan: null }, async () => {
      const { ctx, captured } = fabricate();
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "plan_not_found");
    });
  },
});

// ---------------------------------------------------------------------------
// Patient visibility
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-latest — patient owns plan: 200",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({
        user: { id: PATIENT_ID, role: "patient" },
        activeContext: {
          tenantId: "personal-health",
          membershipId: "personal",
        },
      });
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 200);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "adherence-latest — other patient: 404 plan_not_found (no leak)",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({
        user: { id: OTHER_PATIENT_ID, role: "patient" },
        activeContext: {
          tenantId: "personal-health",
          membershipId: "personal",
        },
      });
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 404);
    });
  },
});

// ---------------------------------------------------------------------------
// Doctor visibility (tenant scoping)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-latest — doctor in prescription's tenant: 200",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate();
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 200);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "adherence-latest — doctor in DIFFERENT tenant: 404 (no leak)",
  async fn() {
    await withStubs(
      { prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }) },
      async () => {
        const { ctx, captured } = fabricate();
        await getLatestSnapshotHandler()(ctx as never);
        assertEquals(captured.status, 404);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// null snapshot tolerance
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-latest — no snapshot yet: 200 with { snapshot: null }",
  async fn() {
    await withStubs({ latest: null }, async () => {
      const { ctx, captured } = fabricate();
      await getLatestSnapshotHandler()(ctx as never);
      assertEquals(captured.status, 200);
      const body = captured.body as { snapshot: AdherenceSnapshot | null };
      assertEquals(body.snapshot, null);
    });
  },
});

// ---------------------------------------------------------------------------
// History endpoint — limit handling
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-snapshots — default limit 10",
  async fn() {
    await withStubs({}, async (handle) => {
      const { ctx, captured } = fabricate();
      await listSnapshotsHandler()(ctx as never);
      assertEquals(captured.status, 200);
      assertEquals(handle.getListLimit(), 10);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "adherence-snapshots — ?limit=500 clamped to 50",
  async fn() {
    await withStubs({}, async (handle) => {
      const { ctx, captured } = fabricate({
        searchParams: { limit: "500" },
      });
      await listSnapshotsHandler()(ctx as never);
      assertEquals(captured.status, 200);
      assertEquals(handle.getListLimit(), 50);
    });
  },
});

Deno.test({
  ...testOpts,
  name: "adherence-snapshots — ?limit=garbage falls back to 10",
  async fn() {
    await withStubs({}, async (handle) => {
      const { ctx, captured } = fabricate({
        searchParams: { limit: "xxx" },
      });
      await listSnapshotsHandler()(ctx as never);
      assertEquals(captured.status, 200);
      assertEquals(handle.getListLimit(), 10);
    });
  },
});

// ---------------------------------------------------------------------------
// Superadmin override
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "adherence-latest — superadmin can read any plan",
  async fn() {
    await withStubs(
      { prescription: fakePrescription({ professionalTenantId: OTHER_TENANT }) },
      async () => {
        const { ctx, captured } = fabricate({
          user: { id: "0000", role: "superadmin" },
          activeContext: { tenantId: "platform", membershipId: "platform-m" },
        });
        await getLatestSnapshotHandler()(ctx as never);
        assertEquals(captured.status, 200);
      },
    );
  },
});
