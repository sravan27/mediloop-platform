/**
 * AdherenceSnapshotRepository (Phase B — PR 12).
 *
 * Append-only DAO for `adherence_snapshots` (migration 085).
 *
 * Notable behaviour:
 *
 *   - **create()** uses `ON CONFLICT DO NOTHING` against the partial
 *     unique index on `(recurring_plan_id, triggered_by_outbox_id)`.
 *     When an outbox retry replays the same `delivery.completed`
 *     event the row is not re-inserted; the existing snapshot is
 *     returned so the engine can short-circuit cleanly.
 *   - **listForPlan()** is the cursor the engine uses to count
 *     consecutive low-score cycles for the §11.2 severe-risk rule.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  AdherenceComponentsJson,
  AdherenceSnapshot,
  CreateAdherenceSnapshot,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

const COLS = `
  id::text                              AS id,
  recurring_plan_id::text               AS recurring_plan_id,
  prescription_id::text                 AS prescription_id,
  prescription_item_id::text            AS prescription_item_id,
  patient_id::text                      AS patient_id,
  animal_id::text                       AS animal_id,
  triggered_by_event,
  triggered_by_outbox_id::text          AS triggered_by_outbox_id,
  consecutive_low_cycles,
  refill_timing_score,
  refill_completion_score,
  dose_confirmation_score,
  clinical_signal_score,
  adherence_score,
  adherence_risk_level,
  components_json,
  is_prn,
  severe_risk_triggered,
  to_char(window_start_date, 'YYYY-MM-DD') AS window_start_date,
  to_char(window_end_date,   'YYYY-MM-DD') AS window_end_date,
  created_at
`;

function toNumOrNull(v: unknown): number | null {
  return v == null ? null : Number(v);
}

function rowToSnapshot(row: Record<string, unknown>): AdherenceSnapshot {
  return {
    id: String(row.id),
    recurringPlanId: String(row.recurring_plan_id),
    prescriptionId: String(row.prescription_id),
    prescriptionItemId: String(row.prescription_item_id),
    patientId: String(row.patient_id),
    animalId: row.animal_id == null ? null : String(row.animal_id),
    triggeredByEvent: row.triggered_by_event as AdherenceSnapshot["triggeredByEvent"],
    triggeredByOutboxId: row.triggered_by_outbox_id == null
      ? null
      : String(row.triggered_by_outbox_id),
    consecutiveLowCycles: Number(row.consecutive_low_cycles ?? 0),
    refillTimingScore: toNumOrNull(row.refill_timing_score),
    refillCompletionScore: toNumOrNull(row.refill_completion_score),
    doseConfirmationScore: toNumOrNull(row.dose_confirmation_score),
    clinicalSignalScore: toNumOrNull(row.clinical_signal_score),
    adherenceScore: toNumOrNull(row.adherence_score),
    adherenceRiskLevel:
      row.adherence_risk_level as AdherenceSnapshot["adherenceRiskLevel"],
    componentsJson: parseComponentsJson(row.components_json),
    isPrn: Boolean(row.is_prn),
    severeRiskTriggered: Boolean(row.severe_risk_triggered),
    windowStartDate: row.window_start_date == null
      ? null
      : String(row.window_start_date),
    windowEndDate: row.window_end_date == null
      ? null
      : String(row.window_end_date),
    createdAt: row.created_at ? String(row.created_at) : "",
  };
}

function parseComponentsJson(raw: unknown): AdherenceComponentsJson {
  if (raw == null) return { componentsPresent: [], components: {}, weightsApplied: {} };
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as AdherenceComponentsJson;
    } catch {
      return { componentsPresent: [], components: {}, weightsApplied: {} };
    }
  }
  return raw as AdherenceComponentsJson;
}

export class AdherenceSnapshotRepository {
  constructor(
    private readonly db: Querier = postgresService as unknown as Querier,
  ) {}

  /**
   * Insert a snapshot. Idempotent against retries of the same outbox
   * event — the partial unique index on
   * `(recurring_plan_id, triggered_by_outbox_id)` lets us return the
   * existing row when ON CONFLICT fires.
   */
  async create(
    input: CreateAdherenceSnapshot,
    runner?: Querier,
  ): Promise<{ snapshot: AdherenceSnapshot; createdNew: boolean }> {
    const exec = runner ?? this.db;
    const { rows } = await exec.query(
      `INSERT INTO adherence_snapshots (
         recurring_plan_id,
         prescription_id,
         prescription_item_id,
         patient_id,
         animal_id,
         triggered_by_event,
         triggered_by_outbox_id,
         consecutive_low_cycles,
         refill_timing_score,
         refill_completion_score,
         dose_confirmation_score,
         clinical_signal_score,
         adherence_score,
         adherence_risk_level,
         components_json,
         is_prn,
         severe_risk_triggered,
         window_start_date,
         window_end_date
       )
       VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid,
         $6, $7::uuid, $8,
         $9, $10, $11, $12, $13,
         $14,
         $15::jsonb,
         $16, $17,
         $18::date, $19::date
       )
       ON CONFLICT (recurring_plan_id, triggered_by_outbox_id)
         WHERE triggered_by_outbox_id IS NOT NULL
         DO NOTHING
       RETURNING ${COLS}`,
      [
        input.recurringPlanId,
        input.prescriptionId,
        input.prescriptionItemId,
        input.patientId,
        input.animalId,
        input.triggeredByEvent,
        input.triggeredByOutboxId,
        input.consecutiveLowCycles,
        input.refillTimingScore,
        input.refillCompletionScore,
        input.doseConfirmationScore,
        input.clinicalSignalScore,
        input.adherenceScore,
        input.adherenceRiskLevel,
        JSON.stringify(input.componentsJson),
        input.isPrn,
        input.severeRiskTriggered,
        input.windowStartDate,
        input.windowEndDate,
      ],
    );

    if (rows.length === 0) {
      // ON CONFLICT DO NOTHING — fetch the existing row so the engine
      // can return a stable "already processed" response.
      if (input.triggeredByOutboxId == null) {
        throw new Error(
          "adherence_snapshots insert returned no row and no outbox id was provided",
        );
      }
      const existing = await this.findByOutboxId(
        input.recurringPlanId,
        input.triggeredByOutboxId,
        exec,
      );
      if (!existing) {
        throw new Error("adherence_snapshots conflict but no existing row found");
      }
      return { snapshot: existing, createdNew: false };
    }
    return { snapshot: rowToSnapshot(rows[0]), createdNew: true };
  }

  async findByOutboxId(
    recurringPlanId: string,
    outboxId: string,
    runner?: Querier,
  ): Promise<AdherenceSnapshot | null> {
    const exec = runner ?? this.db;
    const { rows } = await exec.query(
      `SELECT ${COLS}
         FROM adherence_snapshots
         WHERE recurring_plan_id = $1::uuid
           AND triggered_by_outbox_id = $2::uuid
         LIMIT 1`,
      [recurringPlanId, outboxId],
    );
    if (rows.length === 0) return null;
    return rowToSnapshot(rows[0]);
  }

  /**
   * Most-recent snapshots for a plan, newest first. Used by the
   * engine to compute the `consecutive_low_cycles` running counter
   * for the §11.2 severe-risk rule.
   */
  async listForPlan(
    recurringPlanId: string,
    options: { limit?: number } = {},
    runner?: Querier,
  ): Promise<AdherenceSnapshot[]> {
    const exec = runner ?? this.db;
    const { rows } = await exec.query(
      `SELECT ${COLS}
         FROM adherence_snapshots
         WHERE recurring_plan_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT $2`,
      [recurringPlanId, options.limit ?? 10],
    );
    return rows.map(rowToSnapshot);
  }

  /** Latest single snapshot — convenience for the UI. */
  async latestForPlan(
    recurringPlanId: string,
    runner?: Querier,
  ): Promise<AdherenceSnapshot | null> {
    const list = await this.listForPlan(
      recurringPlanId,
      { limit: 1 },
      runner,
    );
    return list[0] ?? null;
  }
}

export const adherenceSnapshotRepository = new AdherenceSnapshotRepository();
