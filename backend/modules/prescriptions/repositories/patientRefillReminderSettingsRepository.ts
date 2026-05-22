/**
 * Per-patient refill sweep settings (migration 106).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";

export interface PatientRefillReminderSettingsRow {
  userId: string;
  reminderLeadDays: number;
  allowManualReviewReminders: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertPatientRefillReminderSettingsInput {
  userId: string;
  reminderLeadDays: number;
  allowManualReviewReminders: boolean;
}

const SELECT_COLS = `
  user_id::text AS user_id,
  reminder_lead_days,
  allow_manual_review_reminders,
  created_at,
  updated_at
`;

function rowToSettings(row: Record<string, unknown>): PatientRefillReminderSettingsRow {
  return {
    userId: String(row.user_id),
    reminderLeadDays: Number(row.reminder_lead_days),
    allowManualReviewReminders: Boolean(row.allow_manual_review_reminders),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class PatientRefillReminderSettingsRepository {
  async findByUserId(userId: string): Promise<PatientRefillReminderSettingsRow | null> {
    const result = await postgresService.query(
      `SELECT ${SELECT_COLS}
         FROM public.patient_refill_reminder_settings
        WHERE user_id = $1::uuid`,
      [userId],
    );
    const row = result.rows[0];
    return row ? rowToSettings(row) : null;
  }

  async upsert(
    input: UpsertPatientRefillReminderSettingsInput,
  ): Promise<PatientRefillReminderSettingsRow> {
    const result = await postgresService.query(
      `INSERT INTO public.patient_refill_reminder_settings (
         user_id, reminder_lead_days, allow_manual_review_reminders
       ) VALUES ($1::uuid, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET
         reminder_lead_days = EXCLUDED.reminder_lead_days,
         allow_manual_review_reminders = EXCLUDED.allow_manual_review_reminders,
         updated_at = NOW()
       RETURNING ${SELECT_COLS}`,
      [
        input.userId,
        input.reminderLeadDays,
        input.allowManualReviewReminders,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error("patient_refill_reminder_settings upsert returned no row");
    }
    return rowToSettings(row);
  }
}

export const patientRefillReminderSettingsRepository =
  new PatientRefillReminderSettingsRepository();
