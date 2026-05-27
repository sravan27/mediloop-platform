import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  getPatientReminderPreferencesHandler,
  patchPatientReminderPreferencesHandler,
  resetPatientRefillReminderPreferencesServiceForRoutes,
  setPatientRefillReminderPreferencesServiceForRoutes,
} from "../../../backend/modules/prescriptions/routes/patientReminderPreferences.ts";
import {
  buildPreferencesFromRows,
  DEFAULT_REMINDER_LEAD_DAYS,
  PatientRefillReminderPreferencesService,
} from "../../../backend/modules/prescriptions/services/patientRefillReminderPreferencesService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const DOCTOR_ID = "66666666-6666-4666-8666-666666666666";
function fabricate(opts: {
  user?: { id: string; role?: string } | null;
  body?: unknown;
} = {}) {
  const captured = { status: 0 as number, body: undefined as unknown };
  const ctx = {
    state: {
      user: opts.user === null
        ? undefined
        : opts.user ?? { id: PATIENT_ID, role: "patient" },
    } as Record<string, unknown>,
    request: {
      body: (_opts: { type: "json" }) => ({
        value: Promise.resolve(opts.body ?? {}),
      }),
    },
    response: {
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
    },
  };
  return { ctx, captured };
}

function fakeService(): PatientRefillReminderPreferencesService {
  const prefs = buildPreferencesFromRows([], {
    reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
    allowManualReviewReminders: false,
  });
  const prefRepo = {
    loadForUser: () => Promise.resolve([]),
    upsert: () => Promise.resolve({} as never),
    delete: () => Promise.resolve(true),
  };
  const settingsRepo = {
    findByUserId: () => Promise.resolve(null),
    upsert: () =>
      Promise.resolve({
        userId: PATIENT_ID,
        reminderLeadDays: 10,
        allowManualReviewReminders: true,
        createdAt: "2026-05-01T00:00:00.000Z",
        updatedAt: "2026-05-01T00:00:00.000Z",
      }),
  };
  const service = new PatientRefillReminderPreferencesService(
    prefRepo as never,
    settingsRepo as never,
  );
  return service;
}

Deno.test("GET — 401 without user", testOpts, async () => {
  const { ctx, captured } = fabricate({ user: null });
  await getPatientReminderPreferencesHandler(ctx as never);
  assertEquals(captured.status, 401);
});

Deno.test("GET — 403 for doctor", testOpts, async () => {
  const { ctx, captured } = fabricate({
    user: { id: DOCTOR_ID, role: "doctor" },
  });
  await getPatientReminderPreferencesHandler(ctx as never);
  assertEquals(captured.status, 403);
});

Deno.test("GET — returns defaults for patient", testOpts, async () => {
  setPatientRefillReminderPreferencesServiceForRoutes(fakeService());
  try {
    const { ctx, captured } = fabricate();
    await getPatientReminderPreferencesHandler(ctx as never);
    assertEquals(captured.status, 200);
    const body = captured.body as { reminderLeadDays: number };
    assertEquals(body.reminderLeadDays, DEFAULT_REMINDER_LEAD_DAYS);
  } finally {
    resetPatientRefillReminderPreferencesServiceForRoutes();
  }
});

Deno.test("PATCH — invalid lead days rejected", testOpts, async () => {
  setPatientRefillReminderPreferencesServiceForRoutes(fakeService());
  try {
    const { ctx, captured } = fabricate({
      body: { reminderLeadDays: 99 },
    });
    await patchPatientReminderPreferencesHandler(ctx as never);
    assertEquals(captured.status, 400);
    const body = captured.body as { error: string };
    assertEquals(body.error, "invalid_reminder_lead_days");
  } finally {
    resetPatientRefillReminderPreferencesServiceForRoutes();
  }
});
