/**
 * Patient refill reminder preferences — facade over notification_preferences
 * (category `refill`) and patient_refill_reminder_settings (lead days, manual review).
 */

import {
  type NotificationPreferenceRepository,
  notificationPreferenceRepository,
  type NotificationPreferenceRow,
  type PreferenceChannel,
} from "../../notifications/repositories/notificationPreferenceRepository.ts";
import {
  isAllowed,
  isPushInQuietHours,
  resolveEffectiveChannels,
} from "../../notifications/services/preferenceResolver.ts";
import {
  type PatientRefillReminderSettingsRepository,
  patientRefillReminderSettingsRepository,
} from "../repositories/patientRefillReminderSettingsRepository.ts";

export const REFILL_REMINDER_CATEGORY = "refill";
export const DEFAULT_REMINDER_LEAD_DAYS = 5;

export interface PatientRefillReminderChannelPrefs {
  inApp: boolean;
  email: boolean;
  push: boolean;
  /** Reserved — no delivery worker wired yet. */
  sms: boolean;
}

export interface PatientRefillReminderPreferences {
  refillRemindersEnabled: boolean;
  channels: PatientRefillReminderChannelPrefs;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  timezone: string | null;
  reminderLeadDays: number;
  allowManualReviewReminders: boolean;
}

export interface PatchPatientRefillReminderPreferences {
  refillRemindersEnabled?: boolean;
  channels?: Partial<PatientRefillReminderChannelPrefs>;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  timezone?: string | null;
  reminderLeadDays?: number;
  allowManualReviewReminders?: boolean;
}

function rowFor(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  channel: PreferenceChannel,
): NotificationPreferenceRow | undefined {
  return rows.find((r) =>
    r.category === REFILL_REMINDER_CATEGORY && r.channel === channel
  );
}

function channelEnabled(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  channel: PreferenceChannel,
): boolean {
  const wildcard = rowFor(rows, "all");
  if (wildcard && !wildcard.isEnabled) return false;
  const specific = rowFor(rows, channel);
  if (specific) return specific.isEnabled;
  return true;
}

function quietHoursFromRows(
  rows: ReadonlyArray<NotificationPreferenceRow>,
): {
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  timezone: string | null;
} {
  const push = rowFor(rows, "push");
  const all = rowFor(rows, "all");
  const source = push ?? all;
  return {
    quietHoursStart: source?.quietHoursStart ?? null,
    quietHoursEnd: source?.quietHoursEnd ?? null,
    timezone: source?.timezone ?? null,
  };
}

export function buildPreferencesFromRows(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  settings: {
    reminderLeadDays: number;
    allowManualReviewReminders: boolean;
  },
): PatientRefillReminderPreferences {
  const masterOff = rowFor(rows, "all")?.isEnabled === false;
  const quiet = quietHoursFromRows(rows);
  return {
    refillRemindersEnabled: !masterOff,
    channels: {
      inApp: channelEnabled(rows, "in_app") &&
        isAllowed(rows, REFILL_REMINDER_CATEGORY, "websocket"),
      email: channelEnabled(rows, "email"),
      push: channelEnabled(rows, "push") &&
        isAllowed(rows, REFILL_REMINDER_CATEGORY, "fcm"),
      sms: channelEnabled(rows, "sms"),
    },
    ...quiet,
    reminderLeadDays: settings.reminderLeadDays,
    allowManualReviewReminders: settings.allowManualReviewReminders,
  };
}

/** True when at least one refill reminder delivery channel is enabled. */
export function patientHasDeliverableReminderChannel(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  settings: {
    reminderLeadDays: number;
    allowManualReviewReminders: boolean;
  },
): boolean {
  const prefs = buildPreferencesFromRows(rows, settings);
  if (!prefs.refillRemindersEnabled) return false;
  return prefs.channels.inApp || prefs.channels.push || prefs.channels.email ||
    prefs.channels.sms;
}

/** Whether scheduling sweep should skip this patient (no delivery surface now). */
export function shouldSkipReminderSweepForPatient(
  rows: ReadonlyArray<NotificationPreferenceRow>,
  now: Date = new Date(),
  settings: {
    reminderLeadDays: number;
    allowManualReviewReminders: boolean;
  } = {
    reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
    allowManualReviewReminders: false,
  },
): { skip: boolean; reason?: "reminders_disabled" | "quiet_hours" } {
  if (!patientHasDeliverableReminderChannel(rows, settings)) {
    return { skip: true, reason: "reminders_disabled" };
  }

  const prefs = buildPreferencesFromRows(rows, settings);
  if (prefs.channels.sms && !prefs.channels.inApp && !prefs.channels.push) {
    return { skip: false };
  }

  const effective = resolveEffectiveChannels(
    rows,
    REFILL_REMINDER_CATEGORY,
    { fcm: true, websocket: true, database: true },
    now,
  );
  if (effective.allDropped) {
    const reasons = Object.values(effective.skipped);
    if (reasons.every((r) => r === "quiet_hours" || r === "opted_out")) {
      if (reasons.includes("quiet_hours")) {
        return { skip: true, reason: "quiet_hours" };
      }
    }
    return { skip: true, reason: "reminders_disabled" };
  }

  if (
    isPushInQuietHours(rows, REFILL_REMINDER_CATEGORY, now) &&
    !isAllowed(rows, REFILL_REMINDER_CATEGORY, "websocket") &&
    !isAllowed(rows, REFILL_REMINDER_CATEGORY, "database")
  ) {
    return { skip: true, reason: "quiet_hours" };
  }

  return { skip: false };
}

export class PatientRefillReminderPreferencesService {
  constructor(
    private readonly prefRepo: NotificationPreferenceRepository = notificationPreferenceRepository,
    private readonly settingsRepo: PatientRefillReminderSettingsRepository =
      patientRefillReminderSettingsRepository,
  ) {}

  async getForUser(userId: string): Promise<PatientRefillReminderPreferences> {
    const { preferences } = await this.getWithRows(userId);
    return preferences;
  }

  async getWithRows(userId: string): Promise<{
    preferences: PatientRefillReminderPreferences;
    rows: ReadonlyArray<NotificationPreferenceRow>;
  }> {
    const [rows, settingsRow] = await Promise.all([
      this.prefRepo.loadForUser(userId),
      this.settingsRepo.findByUserId(userId),
    ]);
    return {
      rows,
      preferences: buildPreferencesFromRows(rows, {
        reminderLeadDays: settingsRow?.reminderLeadDays ?? DEFAULT_REMINDER_LEAD_DAYS,
        allowManualReviewReminders: settingsRow?.allowManualReviewReminders ??
          false,
      }),
    };
  }

  async patchForUser(
    userId: string,
    patch: PatchPatientRefillReminderPreferences,
  ): Promise<PatientRefillReminderPreferences> {
    const rows = await this.prefRepo.loadForUser(userId);
    const current = await this.getForUser(userId);

    if (patch.refillRemindersEnabled !== undefined) {
      await this.prefRepo.upsert({
        userId,
        category: REFILL_REMINDER_CATEGORY,
        channel: "all",
        isEnabled: patch.refillRemindersEnabled,
        muteSensitivePreviews: rowFor(rows, "all")?.muteSensitivePreviews ?? true,
        quietHoursStart: current.quietHoursStart,
        quietHoursEnd: current.quietHoursEnd,
        timezone: current.timezone,
      });
    }

    const channelMap: Array<{
      key: keyof PatientRefillReminderChannelPrefs;
      channel: PreferenceChannel;
    }> = [
      { key: "inApp", channel: "in_app" },
      { key: "email", channel: "email" },
      { key: "push", channel: "push" },
      { key: "sms", channel: "sms" },
    ];

    if (patch.channels) {
      for (const { key, channel } of channelMap) {
        const value = patch.channels[key];
        if (value === undefined) continue;
        await this.prefRepo.upsert({
          userId,
          category: REFILL_REMINDER_CATEGORY,
          channel,
          isEnabled: value,
          muteSensitivePreviews: rowFor(rows, channel)?.muteSensitivePreviews ?? true,
        });
      }
    }

    const quietTouched = patch.quietHoursStart !== undefined ||
      patch.quietHoursEnd !== undefined ||
      patch.timezone !== undefined;
    if (quietTouched) {
      const pushRow = rowFor(rows, "push");
      await this.prefRepo.upsert({
        userId,
        category: REFILL_REMINDER_CATEGORY,
        channel: "push",
        isEnabled: pushRow?.isEnabled ?? current.channels.push,
        muteSensitivePreviews: pushRow?.muteSensitivePreviews ?? true,
        quietHoursStart: patch.quietHoursStart !== undefined
          ? patch.quietHoursStart
          : current.quietHoursStart,
        quietHoursEnd: patch.quietHoursEnd !== undefined
          ? patch.quietHoursEnd
          : current.quietHoursEnd,
        timezone: patch.timezone !== undefined ? patch.timezone : current.timezone,
      });
    }

    const settingsPatch = {
      reminderLeadDays: patch.reminderLeadDays ?? current.reminderLeadDays,
      allowManualReviewReminders: patch.allowManualReviewReminders ??
        current.allowManualReviewReminders,
    };
    if (
      patch.reminderLeadDays !== undefined ||
      patch.allowManualReviewReminders !== undefined
    ) {
      await this.settingsRepo.upsert({
        userId,
        ...settingsPatch,
      });
    }

    return await this.getForUser(userId);
  }

  async loadPreferenceRowsForPatient(
    patientUserId: string,
  ): Promise<ReadonlyArray<NotificationPreferenceRow>> {
    return await this.prefRepo.loadForUser(patientUserId);
  }
}

export const patientRefillReminderPreferencesService =
  new PatientRefillReminderPreferencesService();
