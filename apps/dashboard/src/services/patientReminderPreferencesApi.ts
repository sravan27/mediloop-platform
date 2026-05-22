import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

export interface PatientRefillReminderChannelPrefs {
  inApp: boolean;
  email: boolean;
  push: boolean;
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

export type PatchPatientRefillReminderPreferences = Partial<
  Pick<
    PatientRefillReminderPreferences,
    | "refillRemindersEnabled"
    | "quietHoursStart"
    | "quietHoursEnd"
    | "timezone"
    | "reminderLeadDays"
    | "allowManualReviewReminders"
  >
> & {
  channels?: Partial<PatientRefillReminderChannelPrefs>;
};

export async function getPatientReminderPreferences(): Promise<
  PatientRefillReminderPreferences
> {
  const res = await fetch(`${MEDILOOP_API_BASE}/api/patient/reminder-preferences`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Failed to load reminder preferences (${res.status})`);
  }
  return res.json() as Promise<PatientRefillReminderPreferences>;
}

export async function patchPatientReminderPreferences(
  patch: PatchPatientRefillReminderPreferences,
): Promise<PatientRefillReminderPreferences> {
  const res = await fetch(`${MEDILOOP_API_BASE}/api/patient/reminder-preferences`, {
    method: "PATCH",
    headers: {
      ...buildAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`Failed to save reminder preferences (${res.status})`);
  }
  return res.json() as Promise<PatientRefillReminderPreferences>;
}
