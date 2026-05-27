/**
 * Scheduling-hint refill reminder sweep — foundation tests.
 *
 * The sweep emits `refill.reminder_due` outbox events only. It must NOT
 * create refill requests, approvals, or pharmacy routing.
 */

import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseStructuredDosage } from "../../../backend/modules/prescriptions/dosage/structuredDosage.ts";
import { RefillSchedulingReminderSweepService } from "../../../backend/modules/prescriptions/services/refillSchedulingReminderSweepService.ts";
import {
  buildPreferencesFromRows,
  DEFAULT_REMINDER_LEAD_DAYS,
  type PatientRefillReminderPreferencesService,
} from "../../../backend/modules/prescriptions/services/patientRefillReminderPreferencesService.ts";
import type { NotificationPreferenceRow } from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPrescriptionPlan,
  RefillRequest,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const PRESCRIBER_ID = "66666666-6666-4666-8666-666666666666";
const PROFESSIONAL_TENANT_ID = "77777777-7777-4777-8777-777777777777";

const DUE_CUTOFF = "2026-05-26";
const NOT_DUE_CUTOFF = "2026-05-20";
function fakePrescription(
  overrides: Partial<Prescription> = {},
): Prescription {
  const base = {
    id: RX_ID,
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_ID,
    prescriberType: "doctor",
    professionalTenantId: PROFESSIONAL_TENANT_ID,
    signedAt: "2026-05-01T10:00:00.000Z",
    ...overrides,
  };
  return base as unknown as Prescription;
}

function schedulableItem(): PrescriptionItem {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "daily_count", count: 2 },
  }).value!;
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
    prescribedQuantity: 60,
    structuredDosage: structured,
    doseAmount: null,
    frequencyPerDay: null,
    boxSize: 30,
  } as unknown as PrescriptionItem;
}

function prnItem(): PrescriptionItem {
  const structured = parseStructuredDosage({
    frequency: { type: "prn", reason: "pain" },
  }).value!;
  return {
    id: ITEM_ID,
    prescriptionId: RX_ID,
    prescribedQuantity: 30,
    structuredDosage: structured,
    doseAmount: null,
    frequencyPerDay: null,
    boxSize: 28,
  } as unknown as PrescriptionItem;
}

function fakePlan(
  overrides: Partial<RecurringPrescriptionPlan> = {},
): RecurringPrescriptionPlan {
  return {
    id: PLAN_ID,
    prescriptionId: RX_ID,
    prescriptionItemId: ITEM_ID,
    patientId: PATIENT_ID,
    cycleType: "days_supply",
    cycleDays: 30,
    totalAllowedRefills: 5,
    refillsUsed: 0,
    startDate: "2026-05-01",
    endDate: null,
    nextEligibleRefillDate: null,
    status: "active",
    requiresDoctorApprovalEachTime: true,
    securedRefillMode: "inherit",
    notes: null,
    lastReminderSentAt: null,
    lastReminderDueDate: null,
    createdAt: "2026-05-01T08:00:00.000Z",
    updatedAt: "2026-05-01T08:00:00.000Z",
    ...overrides,
  } as RecurringPrescriptionPlan;
}

interface Calls {
  listActive: number;
  findOpenForPlan: number;
  requestCreate: number;
  recordReminderSent: Array<{ planId: string; dueDate: string }>;
  outbox: Array<{
    eventType: string;
    aggregateType?: string;
    aggregateId: string;
    payload: Record<string, unknown>;
  }>;
  tx: number;
}

function defaultReminderPrefs() {
  return {
    preferences: buildPreferencesFromRows([], {
      reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
      allowManualReviewReminders: false,
    }),
    rows: [] as NotificationPreferenceRow[],
  };
}

function makeService(opts: {
  plans?: RecurringPrescriptionPlan[];
  openRequest?: RefillRequest | null;
  item?: PrescriptionItem | null;
  prescription?: Prescription | null;
  reminderPrefs?: ReturnType<typeof defaultReminderPrefs>;
}): { service: RefillSchedulingReminderSweepService; calls: Calls } {
  const calls: Calls = {
    listActive: 0,
    findOpenForPlan: 0,
    requestCreate: 0,
    recordReminderSent: [],
    outbox: [],
    tx: 0,
  };

  const planRepo = {
    listActiveForSchedulingSweep: () => {
      calls.listActive++;
      return Promise.resolve(opts.plans ?? []);
    },
    recordReminderSent: (planId: string, dueDate: string) => {
      calls.recordReminderSent.push({ planId, dueDate });
      return Promise.resolve(fakePlan({ id: planId }));
    },
  } as unknown as ConstructorParameters<
    typeof RefillSchedulingReminderSweepService
  >[0];

  const requestRepo = {
    findOpenForPlan: () => {
      calls.findOpenForPlan++;
      return Promise.resolve(opts.openRequest ?? null);
    },
    create: () => {
      calls.requestCreate++;
      return Promise.reject(
        new Error("sweep must not create refill requests"),
      );
    },
  } as unknown as ConstructorParameters<
    typeof RefillSchedulingReminderSweepService
  >[1];

  const prescriptionRepo = {
    findItemById: () =>
      Promise.resolve(
        opts.item === undefined ? schedulableItem() : opts.item,
      ),
    findById: () =>
      Promise.resolve(
        opts.prescription === undefined
          ? fakePrescription()
          : opts.prescription,
      ),
  } as unknown as ConstructorParameters<
    typeof RefillSchedulingReminderSweepService
  >[2];

  const outbox = {
    appendEvent: (input: {
      eventType: string;
      aggregateType?: string;
      aggregateId: string;
      payload?: Record<string, unknown>;
    }) => {
      calls.outbox.push({
        eventType: input.eventType,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        payload: input.payload ?? {},
      });
      return Promise.resolve(undefined as unknown);
    },
  } as unknown as ConstructorParameters<
    typeof RefillSchedulingReminderSweepService
  >[3];

  const tx = (async <T>(fn: (r: QueryRunner) => Promise<T>) => {
    calls.tx++;
    return await fn({} as QueryRunner);
  }) as unknown as ConstructorParameters<
    typeof RefillSchedulingReminderSweepService
  >[4];

  const reminderPrefs = {
    getWithRows: () =>
      Promise.resolve(opts.reminderPrefs ?? defaultReminderPrefs()),
    getForUser: () =>
      Promise.resolve((opts.reminderPrefs ?? defaultReminderPrefs()).preferences),
    loadPreferenceRowsForPatient: () =>
      Promise.resolve((opts.reminderPrefs ?? defaultReminderPrefs()).rows),
  } as unknown as PatientRefillReminderPreferencesService;

  const service = new RefillSchedulingReminderSweepService(
    planRepo,
    requestRepo,
    prescriptionRepo,
    outbox,
    tx,
    reminderPrefs,
  );
  return { service, calls };
}

Deno.test(
  "runSweep force — due plan emits refill.reminder_due with reminderSweep payload",
  testOpts,
  async () => {
    const { service, calls } = makeService({ plans: [fakePlan()] });
    const result = await service.runSweep({
      cutoffDate: DUE_CUTOFF,
      force: true,
    });
    assertEquals(result.enabled, true);
    assertEquals(result.emitted, 1);
    assertEquals(calls.requestCreate, 0);
    assertEquals(calls.outbox.length, 1);
    assertEquals(calls.outbox[0].eventType, "refill.reminder_due");
    assertEquals(calls.outbox[0].aggregateType, "recurring_plan");
    assertEquals(calls.outbox[0].aggregateId, PLAN_ID);
    assertEquals(calls.outbox[0].payload.reminderSweep, true);
    assertEquals(calls.outbox[0].payload.refillRequestId, null);
    assertEquals(calls.recordReminderSent.length, 1);
    assertEquals(
      calls.recordReminderSent[0].dueDate.slice(0, 10),
      DUE_CUTOFF,
    );
  },
);

Deno.test(
  "processPlan — not-yet-due plan skipped",
  testOpts,
  async () => {
    const { service, calls } = makeService({});
    const out = await service.processPlan(fakePlan(), NOT_DUE_CUTOFF);
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "not_due");
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "processPlan — manual_review plan skipped when include flag off",
  testOpts,
  async () => {
    const prev = Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW");
    try {
      Deno.env.delete("MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW");
      const { service, calls } = makeService({ item: prnItem() });
      const out = await service.processPlan(fakePlan(), DUE_CUTOFF);
      assertEquals(out.outcome, "skipped");
      assertEquals(out.skipReason, "manual_review");
      assertEquals(calls.outbox.length, 0);
    } finally {
      if (prev === undefined) {
        Deno.env.delete("MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW");
      } else {
        Deno.env.set("MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW", prev);
      }
    }
  },
);

Deno.test(
  "processPlan — duplicate window suppressed",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      plans: [fakePlan({ lastReminderDueDate: DUE_CUTOFF })],
    });
    const out = await service.processPlan(
      fakePlan({ lastReminderDueDate: DUE_CUTOFF }),
      DUE_CUTOFF,
    );
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "duplicate_window");
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "processPlan — skips when patient disabled refill reminders",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      reminderPrefs: {
        preferences: buildPreferencesFromRows(
          [{
            id: "p1",
            userId: PATIENT_ID,
            category: "refill",
            channel: "all",
            isEnabled: false,
            muteSensitivePreviews: true,
            quietHoursStart: null,
            quietHoursEnd: null,
            timezone: null,
            createdAt: "2026-05-01T00:00:00.000Z",
            updatedAt: "2026-05-01T00:00:00.000Z",
          }],
          {
            reminderLeadDays: 5,
            allowManualReviewReminders: false,
          },
        ),
        rows: [{
          id: "p1",
          userId: PATIENT_ID,
          category: "refill",
          channel: "all",
          isEnabled: false,
          muteSensitivePreviews: true,
          quietHoursStart: null,
          quietHoursEnd: null,
          timezone: null,
          createdAt: "2026-05-01T00:00:00.000Z",
          updatedAt: "2026-05-01T00:00:00.000Z",
        }],
      },
    });
    const out = await service.processPlan(fakePlan(), DUE_CUTOFF);
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "reminders_disabled");
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "processPlan — respects reminder lead days",
  testOpts,
  async () => {
    const { service, calls } = makeService({
      reminderPrefs: {
        preferences: buildPreferencesFromRows([], {
          reminderLeadDays: 2,
          allowManualReviewReminders: false,
        }),
        rows: [],
      },
    });
    const out = await service.processPlan(fakePlan(), "2026-05-10");
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "not_due");
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "runSweep — feature flag off does nothing without force",
  testOpts,
  async () => {
    const prev = Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED");
    try {
      Deno.env.delete("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED");
      const { service, calls } = makeService({ plans: [fakePlan()] });
      const result = await service.runSweep({ cutoffDate: DUE_CUTOFF });
      assertEquals(result.enabled, false);
      assertEquals(result.scanned, 0);
      assertEquals(result.emitted, 0);
      assertEquals(calls.listActive, 0);
      assertEquals(calls.outbox.length, 0);
    } finally {
      if (prev === undefined) {
        Deno.env.delete("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED");
      } else {
        Deno.env.set("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED", prev);
      }
    }
  },
);

Deno.test(
  "processPlan — cooldown suppresses repeat reminder",
  testOpts,
  async () => {
    const { service, calls } = makeService({});
    const out = await service.processPlan(
      fakePlan({ lastReminderSentAt: "2026-05-24T12:00:00.000Z" }),
      DUE_CUTOFF,
    );
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "cooldown");
    assertEquals(calls.outbox.length, 0);
  },
);

Deno.test(
  "runSweep dryRun — emitted count without outbox or recordReminderSent",
  testOpts,
  async () => {
    const { service, calls } = makeService({ plans: [fakePlan()] });
    const result = await service.runSweep({
      cutoffDate: DUE_CUTOFF,
      force: true,
      dryRun: true,
    });
    assertEquals(result.emitted, 1);
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.recordReminderSent.length, 0);
  },
);

Deno.test(
  "processPlan — open refill request skips without outbox",
  testOpts,
  async () => {
    const open = {
      id: "44444444-4444-4444-8444-444444444444",
      recurringPlanId: PLAN_ID,
      prescriptionItemId: ITEM_ID,
      patientId: PATIENT_ID,
      triggeredBy: "system",
      status: "pending_doctor_approval",
      pharmacyTenantId: null,
      resultingOrderId: null,
      doctorDecisionUserId: null,
      doctorDecisionAt: null,
      doctorRejectionReason: null,
      securedArtifactId: null,
      createdAt: "2026-05-14T00:00:00.000Z",
      updatedAt: "2026-05-14T00:00:00.000Z",
    } as RefillRequest;
    const { service, calls } = makeService({ openRequest: open });
    const out = await service.processPlan(fakePlan(), DUE_CUTOFF);
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "open_refill_request");
    assertEquals(calls.outbox.length, 0);
    assertEquals(calls.requestCreate, 0);
  },
);
