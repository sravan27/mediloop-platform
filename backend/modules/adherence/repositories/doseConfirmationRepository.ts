/**
 * DoseConfirmationRepository — Phase C scaffold (PR 12, Choice 4.A).
 *
 * Phase B intentionally has NO API route and NO score contribution
 * from this table. The repo exists today so Phase C can be a
 * code-only change: when patient-app dose confirmations ship, the
 * route handler can land without needing a fresh schema migration
 * and the adherence engine's `dose_confirmation_score` slot can be
 * wired with a one-line repo call.
 *
 * Until then, the methods are correct end-to-end (and unit-tested)
 * but nothing in production calls them.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  CreateDoseConfirmation,
  DoseConfirmation,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

const COLS = `
  id::text                              AS id,
  recurring_plan_id::text               AS recurring_plan_id,
  prescription_item_id::text            AS prescription_item_id,
  patient_id::text                      AS patient_id,
  animal_id::text                       AS animal_id,
  scheduled_at,
  confirmed_at,
  action,
  note,
  source,
  created_at
`;

function rowToConfirmation(row: Record<string, unknown>): DoseConfirmation {
  return {
    id: String(row.id),
    recurringPlanId: String(row.recurring_plan_id),
    prescriptionItemId: String(row.prescription_item_id),
    patientId: String(row.patient_id),
    animalId: row.animal_id == null ? null : String(row.animal_id),
    scheduledAt: row.scheduled_at == null ? null : String(row.scheduled_at),
    confirmedAt: row.confirmed_at == null ? null : String(row.confirmed_at),
    action: row.action as DoseConfirmation["action"],
    note: row.note == null ? null : String(row.note),
    source: row.source as DoseConfirmation["source"],
    createdAt: row.created_at ? String(row.created_at) : "",
  };
}

/** Phase C will set this when patient notes are first stored. Phase B
 *  enforces it as a defensive truncation on write so a future bug in
 *  the route can't quietly drop a giant blob into the audit row. */
export const DOSE_NOTE_MAX_LENGTH = 280;

export class DoseConfirmationRepository {
  constructor(
    private readonly db: Querier = postgresService as unknown as Querier,
  ) {}

  async create(
    input: CreateDoseConfirmation,
    runner?: Querier,
  ): Promise<DoseConfirmation> {
    const exec = runner ?? this.db;
    const truncatedNote = input.note == null
      ? null
      : input.note.length > DOSE_NOTE_MAX_LENGTH
      ? input.note.slice(0, DOSE_NOTE_MAX_LENGTH)
      : input.note;

    const { rows } = await exec.query(
      `INSERT INTO dose_confirmations (
         recurring_plan_id,
         prescription_item_id,
         patient_id,
         animal_id,
         scheduled_at,
         confirmed_at,
         action,
         note,
         source
       )
       VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4::uuid,
         $5::timestamptz, $6::timestamptz,
         $7, $8, $9
       )
       RETURNING ${COLS}`,
      [
        input.recurringPlanId,
        input.prescriptionItemId,
        input.patientId,
        input.animalId,
        input.scheduledAt,
        input.confirmedAt,
        input.action,
        truncatedNote,
        input.source,
      ],
    );
    if (rows.length === 0) {
      throw new Error("dose_confirmations insert returned no row");
    }
    return rowToConfirmation(rows[0]);
  }

  /**
   * Window query used by the Phase C `dose_confirmation_score`
   * calculation. Returns confirmations whose scheduled_at falls in
   * `[fromIso, toIso)`. Confirmations with NULL `scheduled_at` are
   * EXCLUDED — scheduling-driven scoring only looks at prompts the
   * system itself queued.
   */
  async listForPlanWindow(
    recurringPlanId: string,
    fromIso: string,
    toIso: string,
    runner?: Querier,
  ): Promise<DoseConfirmation[]> {
    const exec = runner ?? this.db;
    const { rows } = await exec.query(
      `SELECT ${COLS}
         FROM dose_confirmations
         WHERE recurring_plan_id = $1::uuid
           AND scheduled_at IS NOT NULL
           AND scheduled_at >= $2::timestamptz
           AND scheduled_at <  $3::timestamptz
         ORDER BY scheduled_at ASC`,
      [recurringPlanId, fromIso, toIso],
    );
    return rows.map(rowToConfirmation);
  }

  /**
   * Frontend PR 9 — UI timeline. Returns the most recent
   * confirmations for a plan, **including** free-form (NULL
   * `scheduled_at`) entries so the patient can see everything
   * they've logged. Newest-first; bounded by `limit` so the
   * read can't be turned into a pagination-bypass.
   *
   * Sort uses `COALESCE(scheduled_at, confirmed_at, created_at)`
   * so unscheduled entries still appear in chronological order.
   */
  async listForPlan(
    recurringPlanId: string,
    options: { limit?: number } = {},
    runner?: Querier,
  ): Promise<DoseConfirmation[]> {
    const exec = runner ?? this.db;
    const limit = Math.min(
      Math.max(1, Math.trunc(options.limit ?? 50)),
      200,
    );
    const { rows } = await exec.query(
      `SELECT ${COLS}
         FROM dose_confirmations
         WHERE recurring_plan_id = $1::uuid
         ORDER BY COALESCE(scheduled_at, confirmed_at, created_at) DESC
         LIMIT ${limit}`,
      [recurringPlanId],
    );
    return rows.map(rowToConfirmation);
  }
}

export const doseConfirmationRepository = new DoseConfirmationRepository();
