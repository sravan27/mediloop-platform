import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildPreferencesFromRows,
  DEFAULT_REMINDER_LEAD_DAYS,
  PatientRefillReminderPreferencesService,
  shouldSkipReminderSweepForPatient,
} from "../../../backend/modules/prescriptions/services/patientRefillReminderPreferencesService.ts";
import type { NotificationPreferenceRow } from "../../../backend/modules/notifications/repositories/notificationPreferenceRepository.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const USER_ID = "33333333-3333-4333-8333-333333333333";
function prefRow(
  overrides: Partial<NotificationPreferenceRow> = {},
): NotificationPreferenceRow {
  return {
    id: "pref-1",
    userId: USER_ID,
    category: "refill",
    channel: "all",
    isEnabled: true,
    muteSensitivePreviews: true,
    quietHoursStart: null,
    quietHoursEnd: null,
    timezone: null,
    createdAt: "2026-05-01T00:00:00.000Z",
    updatedAt: "2026-05-01T00:00:00.000Z",
    ...overrides,
  };
}

Deno.test("buildPreferencesFromRows — defaults when no rows", testOpts, () => {
  const prefs = buildPreferencesFromRows([], {
    reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
    allowManualReviewReminders: false,
  });
  assertEquals(prefs.refillRemindersEnabled, true);
  assertEquals(prefs.reminderLeadDays, 5);
  assertEquals(prefs.channels.inApp, true);
  assertEquals(prefs.channels.push, true);
});

Deno.test("shouldSkipReminderSweepForPatient — master off", testOpts, () => {
  const skip = shouldSkipReminderSweepForPatient([
    prefRow({ channel: "all", isEnabled: false }),
  ]);
  assertEquals(skip.skip, true);
  assertEquals(skip.reason, "reminders_disabled");
});

Deno.test("shouldSkipReminderSweepForPatient — quiet hours push-only", testOpts, () => {
  const at = new Date("2026-05-20T23:30:00.000Z");
  const skip = shouldSkipReminderSweepForPatient([
    prefRow({
      channel: "push",
      quietHoursStart: "22:00:00",
      quietHoursEnd: "07:00:00",
      timezone: "UTC",
    }),
    prefRow({ channel: "in_app", isEnabled: false }),
  ], at);
  assertEquals(skip.skip, true);
  assertEquals(skip.reason, "quiet_hours");
});

Deno.test(
  "PatientRefillReminderPreferencesService — patch lead days persists",
  testOpts,
  async () => {
    const upserts: Array<{ reminderLeadDays: number }> = [];
    let storedSettings: {
      reminderLeadDays: number;
      allowManualReviewReminders: boolean;
    } | null = null;
    const prefRepo = {
      loadForUser: () => Promise.resolve([]),
      upsert: () => Promise.resolve(prefRow()),
      delete: () => Promise.resolve(true),
    };
    const settingsRepo = {
      findByUserId: () => Promise.resolve(
        storedSettings
          ? {
            userId: USER_ID,
            reminderLeadDays: storedSettings.reminderLeadDays,
            allowManualReviewReminders: storedSettings.allowManualReviewReminders,
            createdAt: "2026-05-01T00:00:00.000Z",
            updatedAt: "2026-05-01T00:00:00.000Z",
          }
          : null,
      ),
      upsert: (input: {
        reminderLeadDays: number;
        allowManualReviewReminders: boolean;
      }) => {
        upserts.push({ reminderLeadDays: input.reminderLeadDays });
        storedSettings = {
          reminderLeadDays: input.reminderLeadDays,
          allowManualReviewReminders: input.allowManualReviewReminders,
        };
        return Promise.resolve({
          userId: USER_ID,
          reminderLeadDays: input.reminderLeadDays,
          allowManualReviewReminders: input.allowManualReviewReminders,
          createdAt: "2026-05-01T00:00:00.000Z",
          updatedAt: "2026-05-01T00:00:00.000Z",
        });
      },
    };
    const service = new PatientRefillReminderPreferencesService(
      prefRepo as never,
      settingsRepo as never,
    );
    const updated = await service.patchForUser(USER_ID, { reminderLeadDays: 10 });
    assertEquals(updated.reminderLeadDays, 10);
    assertEquals(upserts[0].reminderLeadDays, 10);
  },
);
