/**
 * Frontend PR 3 — handler-level tests for
 *
 *   GET /api/recurring-plans
 *
 * Role-aware SELECT-only list endpoint. Covers:
 *   - 401 when no user
 *   - 400 when doctor/vet has no active tenant
 *   - 400 when superadmin omits `?patientId=...`
 *   - patient happy path → `listByPatient(actor.userId)`
 *   - prescriber happy path → `listForPrescribingTenant(actor.tenantId)`
 *   - superadmin happy path with `?patientId=...`
 *   - status + limit query params are forwarded to the repo verbatim
 *   - status values not in the whitelist are silently dropped (no 400)
 *   - role outside the allowed set → 403
 *
 * Repo methods on the cached singleton are stubbed exactly like the
 * PR 1 / PR 2 handler tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { listPlansForActorHandler } from "../../../backend/modules/prescriptions/routes/recurringPlans.ts";
import { recurringPlanRepository } from "../../../backend/modules/prescriptions/repositories/recurringPlanRepository.ts";
import { prescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPlanStatus,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PRESCRIBER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PRESCRIBER_MEMBERSHIP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRESCRIBER_TENANT = "11111111-1111-4111-8111-111111111111";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PATIENT_ID = "33333333-3333-4333-8333-333333333333";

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
  searchParams?: Record<string, string>;
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL("http://test.local/api/recurring-plans");
  for (const [k, v] of Object.entries(opts.searchParams ?? {})) {
    url.searchParams.set(k, v);
  }

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: PRESCRIBER_ID,
        role: "doctor",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: PRESCRIBER_TENANT,
          membershipId: PRESCRIBER_MEMBERSHIP,
          tenantRole: "doctor",
        },
    },
    request: {
      ip: "127.0.0.1",
      headers: new Headers(),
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

function fakePrescription(
  overrides: Partial<Prescription> = {},
): Prescription {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_ID,
    professionalTenantId: PRESCRIBER_TENANT,
    createdByMembershipId: PRESCRIBER_MEMBERSHIP,
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "recurring",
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
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(
  overrides: Partial<PrescriptionItem> = {},
): PrescriptionItem {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: "55555555-5555-4555-8555-555555555555",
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
    frequencyPerDay: 1,
    durationDays: 30,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  };
}

function fakePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: "ee555555-eeee-4eee-8eee-eeeeeeeeeeee",
    prescriptionId: "55555555-5555-4555-8555-555555555555",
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

interface RepoCallTracker {
  byPatient: Array<{
    patientId: string;
    options: { status?: RecurringPlanStatus; limit?: number };
  }>;
  byTenant: Array<{
    tenantId: string;
    options: { status?: RecurringPlanStatus; limit?: number };
  }>;
}

function withStubs<T>(
  stubs: {
    listByPatient?: (
      pid: string,
      opts: { status?: RecurringPlanStatus; limit?: number },
    ) => Promise<RecurringPrescriptionPlan[]>;
    listForPrescribingTenant?: (
      tid: string,
      opts: { status?: RecurringPlanStatus; limit?: number },
    ) => Promise<RecurringPrescriptionPlan[]>;
  },
  body: (calls: RepoCallTracker) => Promise<T>,
): Promise<T> {
  const calls: RepoCallTracker = { byPatient: [], byTenant: [] };
  const origByPatient = recurringPlanRepository.listByPatient.bind(
    recurringPlanRepository,
  );
  const origByTenant = recurringPlanRepository.listForPrescribingTenant.bind(
    recurringPlanRepository,
  );
  const origRxFindById = prescriptionRepository.findById.bind(
    prescriptionRepository,
  );
  const origRxFindItemById = prescriptionRepository.findItemById.bind(
    prescriptionRepository,
  );
  (prescriptionRepository as unknown as {
    findById: typeof origRxFindById;
  }).findById = () => Promise.resolve(fakePrescription());
  (prescriptionRepository as unknown as {
    findItemById: typeof origRxFindItemById;
  }).findItemById = () => Promise.resolve(fakeItem());
  (recurringPlanRepository as unknown as {
    listByPatient: typeof origByPatient;
  }).listByPatient = (pid, opts = {}) => {
    calls.byPatient.push({ patientId: pid, options: opts });
    return stubs.listByPatient
      ? stubs.listByPatient(pid, opts)
      : Promise.resolve([]);
  };
  (recurringPlanRepository as unknown as {
    listForPrescribingTenant: typeof origByTenant;
  }).listForPrescribingTenant = (tid, opts = {}) => {
    calls.byTenant.push({ tenantId: tid, options: opts });
    return stubs.listForPrescribingTenant
      ? stubs.listForPrescribingTenant(tid, opts)
      : Promise.resolve([]);
  };
  return body(calls).finally(() => {
    (recurringPlanRepository as unknown as {
      listByPatient: typeof origByPatient;
    }).listByPatient = origByPatient;
    (recurringPlanRepository as unknown as {
      listForPrescribingTenant: typeof origByTenant;
    }).listForPrescribingTenant = origByTenant;
    (prescriptionRepository as unknown as {
      findById: typeof origRxFindById;
    }).findById = origRxFindById;
    (prescriptionRepository as unknown as {
      findItemById: typeof origRxFindItemById;
    }).findItemById = origRxFindItemById;
  });
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list-plans — 401 when no user on ctx.state",
  async fn() {
    const { ctx, captured } = fabricate({ user: null });
    await listPlansForActorHandler()(ctx as never);
    assertEquals(captured.status, 401);
  },
});

// ---------------------------------------------------------------------------
// Prescriber path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list-plans — doctor: calls listForPrescribingTenant with actor.tenantId",
  async fn() {
    await withStubs(
      {
        listForPrescribingTenant: () => Promise.resolve([fakePlan()]),
      },
      async (calls) => {
        const { ctx, captured } = fabricate({
          searchParams: { status: "active", limit: "25" },
        });
        await listPlansForActorHandler()(ctx as never);
        assertEquals(captured.status, 200);
        const body = captured.body as { plans: RecurringPrescriptionPlan[] };
        assertEquals(body.plans.length, 1);
        assertEquals(calls.byTenant.length, 1);
        assertEquals(calls.byTenant[0].tenantId, PRESCRIBER_TENANT);
        assertEquals(calls.byTenant[0].options.status, "active");
        assertEquals(calls.byTenant[0].options.limit, 25);
        assertEquals(calls.byPatient.length, 0);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "list-plans — doctor without active tenant: 400 active_tenant_required",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({
        activeContext: { tenantId: "", membershipId: "" },
      });
      await listPlansForActorHandler()(ctx as never);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "active_tenant_required");
    });
  },
});

// ---------------------------------------------------------------------------
// Patient path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list-plans — patient: calls listByPatient(actor.userId), ignores tenant",
  async fn() {
    await withStubs(
      { listByPatient: () => Promise.resolve([fakePlan()]) },
      async (calls) => {
        const { ctx, captured } = fabricate({
          user: { id: PATIENT_ID, role: "patient" },
          activeContext: {
            tenantId: "personal-health",
            membershipId: "personal-membership",
          },
        });
        await listPlansForActorHandler()(ctx as never);
        assertEquals(captured.status, 200);
        assertEquals(calls.byPatient.length, 1);
        assertEquals(calls.byPatient[0].patientId, PATIENT_ID);
        assertEquals(calls.byTenant.length, 0);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Superadmin path
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list-plans — superadmin without ?patientId: 400 patient_id_required",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({
        user: { id: "0000", role: "superadmin" },
        activeContext: { tenantId: "platform", membershipId: "platform-m" },
      });
      await listPlansForActorHandler()(ctx as never);
      assertEquals(captured.status, 400);
      const body = captured.body as { code: string };
      assertEquals(body.code, "patient_id_required");
    });
  },
});

Deno.test({
  ...testOpts,
  name: "list-plans — superadmin with ?patientId: calls listByPatient(target patient)",
  async fn() {
    await withStubs(
      { listByPatient: () => Promise.resolve([fakePlan()]) },
      async (calls) => {
        const { ctx, captured } = fabricate({
          user: { id: "0000", role: "superadmin" },
          activeContext: { tenantId: "platform", membershipId: "platform-m" },
          searchParams: { patientId: OTHER_PATIENT_ID },
        });
        await listPlansForActorHandler()(ctx as never);
        assertEquals(captured.status, 200);
        assertEquals(calls.byPatient[0].patientId, OTHER_PATIENT_ID);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Status whitelist + invalid input forgiveness
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "list-plans — unknown status value is silently dropped (forward-compat)",
  async fn() {
    await withStubs(
      { listForPrescribingTenant: () => Promise.resolve([]) },
      async (calls) => {
        const { ctx, captured } = fabricate({
          searchParams: { status: "future_value_x" },
        });
        await listPlansForActorHandler()(ctx as never);
        assertEquals(captured.status, 200);
        assertEquals(calls.byTenant[0].options.status, undefined);
      },
    );
  },
});

Deno.test({
  ...testOpts,
  name: "list-plans — limit clamped to 200 and floored at default on garbage input",
  async fn() {
    await withStubs(
      { listForPrescribingTenant: () => Promise.resolve([]) },
      async (calls) => {
        // Too high → clamps to 200
        const a = fabricate({ searchParams: { limit: "9999" } });
        await listPlansForActorHandler()(a.ctx as never);
        assertEquals(calls.byTenant[0].options.limit, 200);

        // Garbage → falls back to default (50)
        const b = fabricate({ searchParams: { limit: "xx" } });
        await listPlansForActorHandler()(b.ctx as never);
        assertEquals(calls.byTenant[1].options.limit, 50);
      },
    );
  },
});

// ---------------------------------------------------------------------------
// Unauthorised role
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "list-plans — pharmacist role: 403 role_cannot_list_plans",
  async fn() {
    await withStubs({}, async () => {
      const { ctx, captured } = fabricate({
        user: { id: "ph-1", role: "pharmacist" },
      });
      await listPlansForActorHandler()(ctx as never);
      assertEquals(captured.status, 403);
      const body = captured.body as { code: string };
      assertEquals(body.code, "role_cannot_list_plans");
    });
  },
});
