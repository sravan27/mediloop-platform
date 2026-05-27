/**
 * Frontend PR 1 — handler-level tests for the new
 *
 *   GET /api/prescriptions/:prescriptionId/items/:itemId/recurring-plan
 *
 * SELECT-only endpoint that returns the active recurring plan for a
 * prescription item, or `null` if there isn't one. It is the data
 * source for the "active recurring plan" strip the doctor sees on the
 * rewritten prescription detail page.
 *
 * We unit-test the handler directly (no Oak app, no HTTP server) by
 * fabricating a minimal ctx and replacing the two repository
 * singletons' methods with stubs. The handler imports
 * `recurringPlanRepository` at module level and `prescriptionRepository`
 * via dynamic import; both resolve to the same cached module instance
 * we patch here.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getActivePlanForItemHandler } from "../../../backend/modules/prescriptions/routes/recurringPlans.ts";
import { recurringPlanRepository } from "../../../backend/modules/prescriptions/repositories/recurringPlanRepository.ts";
import { prescriptionRepository } from "../../../backend/modules/prescriptions/repositories/prescriptionRepository.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCTOR = "33333333-3333-3333-8333-333333333333";
const TENANT = "44444444-4444-4444-8444-444444444444";
const RX_ID = "11111111-1111-1111-8111-111111111111";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const PLAN_ID = "77777777-7777-4777-8777-777777777777";

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}
function fabricate(opts: {
  user?: { id: string; role: string } | null;
  activeContext?: { tenantId: string; membershipId: string } | null;
  params?: Record<string, string>;
} = {}) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };

  const ctx = {
    state: {
      user: opts.user === null ? undefined : opts.user ?? {
        id: DOCTOR,
        role: "doctor",
      },
      activeContext: opts.activeContext === null
        ? undefined
        : opts.activeContext ?? {
          tenantId: TENANT,
          membershipId: "55555555-5555-5555-8555-555555555555",
        },
    },
    params: opts.params ?? {
      prescriptionId: RX_ID,
      itemId: ITEM_ID,
    },
    request: {
      ip: "127.0.0.1",
      headers: new Headers(),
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
    id: RX_ID,
    countryCode: "FR",
    patientId: "22222222-2222-2222-8222-222222222222",
    animalId: null,
    prescriberUserId: DOCTOR,
    professionalTenantId: TENANT,
    createdByMembershipId: "55555555-5555-5555-8555-555555555555",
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
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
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
    ...overrides,
  };
}

function fakePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: "22222222-2222-2222-8222-222222222222",
    cycleType: "monthly",
    cycleDays: 30,
    totalAllowedRefills: 6,
    refillsUsed: 0,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: "2026-05-31",
    status: "active",
    requiresDoctorApprovalEachTime: false,
    securedRefillMode: "inherit",
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    notes: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

/**
 * Swap repo singletons' methods with stubs and remember the originals
 * so we can restore them after the assertion. Mutating the singleton's
 * methods works because both the static and the dynamic import in the
 * handler resolve to the same cached module instance.
 */
function withStubs<T>(
  stubs: {
    findRx?: (id: string) => Promise<Prescription | null>;
    findItem?: (id: string) => Promise<PrescriptionItem | null>;
    findActive?: (
      itemId: string,
    ) => Promise<RecurringPrescriptionPlan | null>;
  },
  body: () => Promise<T>,
): Promise<T> {
  const origRx = prescriptionRepository.findById.bind(prescriptionRepository);
  const origItem = prescriptionRepository.findItemById.bind(
    prescriptionRepository,
  );
  const origPlan = recurringPlanRepository.findActiveByItemId.bind(
    recurringPlanRepository,
  );
  if (stubs.findRx) {
    (prescriptionRepository as unknown as {
      findById: (id: string) => Promise<Prescription | null>;
    }).findById = stubs.findRx;
  }
  if (stubs.findItem) {
    (prescriptionRepository as unknown as {
      findItemById: (id: string) => Promise<PrescriptionItem | null>;
    }).findItemById = stubs.findItem;
  }
  if (stubs.findActive) {
    (recurringPlanRepository as unknown as {
      findActiveByItemId: (
        id: string,
      ) => Promise<RecurringPrescriptionPlan | null>;
    }).findActiveByItemId = stubs.findActive;
  }
  return body().finally(() => {
    (prescriptionRepository as unknown as {
      findById: (id: string) => Promise<Prescription | null>;
    }).findById = origRx;
    (prescriptionRepository as unknown as {
      findItemById: (id: string) => Promise<PrescriptionItem | null>;
    }).findItemById = origItem;
    (recurringPlanRepository as unknown as {
      findActiveByItemId: (
        id: string,
      ) => Promise<RecurringPrescriptionPlan | null>;
    }).findActiveByItemId = origPlan;
  });
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 401 when no user on ctx.state",
  async fn() {
    const { ctx, captured } = fabricate({ user: null });
    await getActivePlanForItemHandler()(ctx as never);
    assertEquals(captured.status, 401);
  },
});

// ---------------------------------------------------------------------------
// Happy path — plan exists
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 200 + { plan } when an active plan exists",
  async fn() {
    await withStubs({
      findRx: (_id) => Promise.resolve(fakeRx()),
      findItem: (_id) => Promise.resolve(fakeItem()),
      findActive: (_id) => Promise.resolve(fakePlan()),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 200);
      assertEquals(captured.type, "json");
      const body = captured.body as {
        plan: RecurringPrescriptionPlan | null;
        schedulingHint?: { confidence: string };
      };
      assertEquals(body.plan?.id, PLAN_ID);
      assertEquals(body.plan?.status, "active");
      assertEquals(typeof body.schedulingHint?.confidence, "string");
    });
  },
});

// ---------------------------------------------------------------------------
// Happy path — no active plan
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 200 + { plan: null } when none active",
  async fn() {
    await withStubs({
      findRx: (_id) => Promise.resolve(fakeRx()),
      findItem: (_id) => Promise.resolve(fakeItem()),
      findActive: (_id) => Promise.resolve(null),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 200);
      const body = captured.body as { plan: RecurringPrescriptionPlan | null };
      assertEquals(body.plan, null);
    });
  },
});

// ---------------------------------------------------------------------------
// Existence-hiding: tenant mismatch → 404 (not 403)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 404 when prescription is in another tenant",
  async fn() {
    await withStubs({
      findRx: (_id) =>
        Promise.resolve(fakeRx({ professionalTenantId: "other-tenant" })),
      findItem: (_id) => Promise.resolve(fakeItem()),
      findActive: (_id) => Promise.resolve(fakePlan()),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "prescription_not_found");
    });
  },
});

// ---------------------------------------------------------------------------
// 404 when prescription doesn't exist
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 404 when prescription doesn't exist",
  async fn() {
    await withStubs({
      findRx: (_id) => Promise.resolve(null),
      findItem: (_id) => Promise.resolve(fakeItem()),
      findActive: (_id) => Promise.resolve(fakePlan()),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 404);
    });
  },
});

// ---------------------------------------------------------------------------
// 404 when the item belongs to a different prescription
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "active-plan-for-item — 404 when item belongs to a different prescription",
  async fn() {
    await withStubs({
      findRx: (_id) => Promise.resolve(fakeRx()),
      findItem: (_id) =>
        Promise.resolve(fakeItem({ prescriptionId: "different-rx" })),
      findActive: (_id) => Promise.resolve(fakePlan()),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "prescription_item_not_found");
    });
  },
});

// ---------------------------------------------------------------------------
// 404 when item doesn't exist
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "active-plan-for-item — 404 when item doesn't exist",
  async fn() {
    await withStubs({
      findRx: (_id) => Promise.resolve(fakeRx()),
      findItem: (_id) => Promise.resolve(null),
      findActive: (_id) => Promise.resolve(fakePlan()),
    }, async () => {
      const { ctx, captured } = fabricate();
      await getActivePlanForItemHandler()(ctx as never);
      assertEquals(captured.status, 404);
      const body = captured.body as { code: string };
      assertEquals(body.code, "prescription_item_not_found");
    });
  },
});
