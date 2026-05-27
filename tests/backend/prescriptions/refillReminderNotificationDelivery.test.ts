/**
 * Refill reminder notification delivery — preference, sweep safety, SMS, privacy.
 */

import {
  assert,
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createRefillNotificationHandler } from "../../../backend/modules/prescriptions/eventHandlers/refillNotificationHandler.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";
import { RefillSchedulingReminderSweepService } from "../../../backend/modules/prescriptions/services/refillSchedulingReminderSweepService.ts";
import {
  buildPreferencesFromRows,
  DEFAULT_REMINDER_LEAD_DAYS,
} from "../../../backend/modules/prescriptions/services/patientRefillReminderPreferencesService.ts";
import type { NotificationPreferenceRow } from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";
import type {
  Prescription,
  PrescriptionItem,
  RecurringPrescriptionPlan,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { QueryRunner } from "../../../backend/shared/services/transaction.ts";
import { parseStructuredDosage } from "../../../backend/modules/prescriptions/dosage/structuredDosage.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const RX_ID = "55555555-5555-4555-8555-555555555555";
const PRESCRIBER_ID = "66666666-6666-4666-8666-666666666666";
const OUTBOX_ID = "77777777-7777-4777-8777-777777777777";
const DUE_CUTOFF = "2026-05-26";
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

function fakePrescription(): Prescription {
  return {
    id: RX_ID,
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_ID,
    prescriberType: "doctor",
    professionalTenantId: "99999999-9999-4999-8999-999999999999",
    signedAt: "2026-05-01T10:00:00.000Z",
  } as unknown as Prescription;
}

function makeSweepService(
  reminderPrefs: ReturnType<typeof defaultPrefs>,
): {
  service: RefillSchedulingReminderSweepService;
  outbox: Array<Record<string, unknown>>;
  recordReminder: number;
} {
  const outbox: Array<Record<string, unknown>> = [];
  let recordReminder = 0;
  const planRepo = {
    listActiveForSchedulingSweep: () => Promise.resolve([fakePlan()]),
    recordReminderSent: () => {
      recordReminder++;
      return Promise.resolve(fakePlan());
    },
  };
  const requestRepo = {
    findOpenForPlan: () => Promise.resolve(null),
    create: () =>
      Promise.reject(new Error("must not create refill requests")),
  };
  const prescriptionRepo = {
    findItemById: () => Promise.resolve(schedulableItem()),
    findById: () => Promise.resolve(fakePrescription()),
  };
  const outboxRepo = {
    appendEvent: (input: { payload?: Record<string, unknown> }) => {
      outbox.push(input.payload ?? {});
      return Promise.resolve(undefined);
    },
  };
  const tx = async <T>(fn: (r: QueryRunner) => Promise<T>) =>
    await fn({} as QueryRunner);
  const reminderPrefsSvc = {
    getWithRows: () => Promise.resolve(reminderPrefs),
    getForUser: () => Promise.resolve(reminderPrefs.preferences),
    loadPreferenceRowsForPatient: () => Promise.resolve(reminderPrefs.rows),
  };
  const service = new RefillSchedulingReminderSweepService(
    planRepo as never,
    requestRepo as never,
    prescriptionRepo as never,
    outboxRepo as never,
    tx as never,
    reminderPrefsSvc as never,
  );
  return { service, outbox, recordReminder };
}

function defaultPrefs() {
  return {
    preferences: buildPreferencesFromRows([], {
      reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
      allowManualReviewReminders: false,
    }),
    rows: [] as NotificationPreferenceRow[],
  };
}

function disabledPrefs() {
  const row: NotificationPreferenceRow = {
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
  };
  return {
    preferences: buildPreferencesFromRows([row], {
      reminderLeadDays: 5,
      allowManualReviewReminders: false,
    }),
    rows: [row],
  };
}

Deno.test(
  "sweep dryRun — counts emit without outbox or dedupe writes",
  testOpts,
  async () => {
    const { service, outbox, recordReminder } = makeSweepService(defaultPrefs());
    const result = await service.runSweep({
      force: true,
      dryRun: true,
      cutoffDate: DUE_CUTOFF,
    });
    assertEquals(result.emitted, 1);
    assertEquals(outbox.length, 0);
    assertEquals(recordReminder, 0);
  },
);

Deno.test(
  "sweep — patient disabled reminders skips before outbox",
  testOpts,
  async () => {
    const { service, outbox } = makeSweepService(disabledPrefs());
    const out = await service.processPlan(fakePlan(), DUE_CUTOFF);
    assertEquals(out.outcome, "skipped");
    assertEquals(out.skipReason, "reminders_disabled");
    assertEquals(outbox.length, 0);
  },
);

Deno.test(
  "sweep — manual_review skipped unless patient opted in",
  testOpts,
  async () => {
    const prnStructured = parseStructuredDosage({
      frequency: { type: "prn", reason: "pain" },
    }).value!;
    const prnItem = {
      id: ITEM_ID,
      prescriptionId: RX_ID,
      prescribedQuantity: 30,
      structuredDosage: prnStructured,
      doseAmount: null,
      frequencyPerDay: null,
      boxSize: 28,
    } as unknown as PrescriptionItem;
    const { service, outbox } = makeSweepService(defaultPrefs());
    const planRepo = {
      listActiveForSchedulingSweep: () => Promise.resolve([fakePlan()]),
      recordReminderSent: () => Promise.resolve(fakePlan()),
    };
    const svc = new RefillSchedulingReminderSweepService(
      planRepo as never,
      { findOpenForPlan: () => Promise.resolve(null) } as never,
      {
        findItemById: () => Promise.resolve(prnItem),
        findById: () => Promise.resolve(fakePrescription()),
      } as never,
      { appendEvent: () => Promise.resolve(undefined) } as never,
      async <T>(fn: (r: QueryRunner) => Promise<T>) =>
        await fn({} as QueryRunner),
      {
        getWithRows: () => Promise.resolve(defaultPrefs()),
      } as never,
    );
    const skipped = await svc.processPlan(fakePlan(), DUE_CUTOFF);
    assertEquals(skipped.outcome, "skipped");
    assertEquals(skipped.skipReason, "manual_review");
    assertEquals(outbox.length, 0);

    const optedInOutbox: Array<Record<string, unknown>> = [];
    const prnSvc = new RefillSchedulingReminderSweepService(
      planRepo as never,
      { findOpenForPlan: () => Promise.resolve(null) } as never,
      {
        findItemById: () => Promise.resolve(prnItem),
        findById: () => Promise.resolve(fakePrescription()),
      } as never,
      {
        appendEvent: (input: { payload?: Record<string, unknown> }) => {
          optedInOutbox.push(input.payload ?? {});
          return Promise.resolve(undefined);
        },
      } as never,
      async <T>(fn: (r: QueryRunner) => Promise<T>) =>
        await fn({} as QueryRunner),
      {
        getWithRows: () =>
          Promise.resolve({
            preferences: buildPreferencesFromRows([], {
              reminderLeadDays: 5,
              allowManualReviewReminders: true,
            }),
            rows: [],
          }),
      } as never,
    );
    const emitted = await prnSvc.processPlan(
      fakePlan({ nextEligibleRefillDate: DUE_CUTOFF }),
      DUE_CUTOFF,
    );
    assertEquals(emitted.outcome, "emitted");
    assertEquals(optedInOutbox.length, 1);
  },
);

Deno.test(
  "handler — scheduling sweep sets screenPath and omits review_note for patient",
  testOpts,
  async () => {
    const userCalls: Array<{ userId: string; payload: { data?: Record<string, unknown> } }> = [];
    const send = (userId: string, payload: { data?: Record<string, unknown> }) => {
      userCalls.push({ userId, payload });
      return Promise.resolve({ success: true });
    };
    const handler = createRefillNotificationHandler({
      send: send as never,
      sendToTopic: (() => Promise.resolve({ success: true })) as never,
      sendPatientRefillSms: async () => {},
    });
    const record: OutboxRecord = {
      id: OUTBOX_ID,
      eventType: "refill.reminder_due",
      aggregateType: "recurring_plan",
      aggregateId: PLAN_ID,
      tenantId: null,
      payload: {
        reminderSweep: true,
        refillRequestId: null,
        recurringPlanId: PLAN_ID,
        prescriptionId: RX_ID,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        prescriberType: "doctor",
        review_note: "Internal clinician note — must not leak",
        medicationName: "SecretDrug 500mg",
      },
      metadata: {},
      correlationId: null,
      status: "pending",
      retryCount: 0,
      nextAttemptAt: "2026-05-01T00:00:00.000Z",
      lastError: null,
      createdAt: "2026-05-01T00:00:00.000Z",
      publishedAt: null,
    };
    await handler.handle(record);
    const patient = userCalls.find((c) => c.userId === PATIENT_ID)!;
    assert(patient);
    assertEquals(patient.payload.data?.screenPath, `/adherence/${PLAN_ID}`);
    const dataStr = JSON.stringify(patient.payload.data ?? {});
    assert(!dataStr.includes("review_note"));
    assert(!dataStr.includes("SecretDrug"));
    assert(!patient.payload.data?.rejectionReason);
  },
);

Deno.test(
  "handler — production path uses no-op SMS (no sendPatientRefillSms override)",
  testOpts,
  async () => {
    const handler = createRefillNotificationHandler({
      send: (() => Promise.resolve({ success: true })) as never,
      sendToTopic: (() => Promise.resolve({ success: true })) as never,
    });
    const record: OutboxRecord = {
      id: OUTBOX_ID,
      eventType: "refill.reminder_due",
      aggregateType: "recurring_plan",
      aggregateId: PLAN_ID,
      tenantId: null,
      payload: {
        reminderSweep: true,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        recurringPlanId: PLAN_ID,
      },
      metadata: {},
      correlationId: null,
      status: "pending",
      retryCount: 0,
      nextAttemptAt: "2026-05-01T00:00:00.000Z",
      lastError: null,
      createdAt: "2026-05-01T00:00:00.000Z",
      publishedAt: null,
    };
    await handler.handle(record);
  },
);

Deno.test(
  "handler — injectable SMS hook called once per reminder_due",
  testOpts,
  async () => {
    let smsCalls = 0;
    const handler = createRefillNotificationHandler({
      send: (() => Promise.resolve({ success: true })) as never,
      sendToTopic: (() => Promise.resolve({ success: true })) as never,
      sendPatientRefillSms: async () => {
        smsCalls++;
      },
    });
    await handler.handle({
      id: OUTBOX_ID,
      eventType: "refill.reminder_due",
      aggregateType: "recurring_plan",
      aggregateId: PLAN_ID,
      tenantId: null,
      payload: {
        reminderSweep: true,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        recurringPlanId: PLAN_ID,
      },
      metadata: {},
      correlationId: null,
      status: "pending",
      retryCount: 0,
      nextAttemptAt: "2026-05-01T00:00:00.000Z",
      lastError: null,
      createdAt: "2026-05-01T00:00:00.000Z",
      publishedAt: null,
    });
    assertEquals(smsCalls, 1);
  },
);

Deno.test(
  "handler — manual_review sweep copy mentions doctor review",
  testOpts,
  async () => {
    const bodies: string[] = [];
    const handler = createRefillNotificationHandler({
      send: ((_uid: string, p: { body: string }) => {
        bodies.push(p.body);
        return Promise.resolve({ success: true });
      }) as never,
      sendToTopic: (() => Promise.resolve({ success: true })) as never,
      sendPatientRefillSms: async () => {},
    });
    await handler.handle({
      id: OUTBOX_ID,
      eventType: "refill.reminder_due",
      aggregateType: "recurring_plan",
      aggregateId: PLAN_ID,
      tenantId: null,
      payload: {
        reminderSweep: true,
        manualReviewRequired: true,
        patientId: PATIENT_ID,
        prescriberUserId: PRESCRIBER_ID,
        recurringPlanId: PLAN_ID,
      },
      metadata: {},
      correlationId: null,
      status: "pending",
      retryCount: 0,
      nextAttemptAt: "2026-05-01T00:00:00.000Z",
      lastError: null,
      createdAt: "2026-05-01T00:00:00.000Z",
      publishedAt: null,
    });
    assert(
      bodies.some((b) => b.includes("may require review by your doctor")),
    );
  },
);
