import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  ConsumptionEstimateSource,
  MedicationConsumptionEstimate,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `medication_consumption_estimates`
 * (migration_074).
 *
 * Append-only history table — one row per estimate. The latest by
 * `computed_at` for a given (recurring_plan_id) is the live
 * estimate the reminder sweep reads via `getLatestForPlan`. We
 * deliberately don't UPDATE existing rows: keeping the trail lets
 * the patient UI show "your last 3 weeks' refill cadence".
 */

const COLUMNS = `
  id::text                                AS id,
  recurring_plan_id::text                 AS recurring_plan_id,
  prescription_item_id::text              AS prescription_item_id,
  patient_id::text                        AS patient_id,
  estimated_quantity_remaining,
  estimated_days_remaining,
  estimated_run_out_date,
  estimate_source,
  computed_at,
  created_at
`;

export interface CreateConsumptionEstimateRow {
  recurringPlanId: string;
  prescriptionItemId: string;
  patientId: string;
  estimatedQuantityRemaining: number;
  estimatedDaysRemaining: number;
  estimatedRunOutDate: string;
  estimateSource: ConsumptionEstimateSource;
}

export class ConsumptionEstimateRepository {
  async create(
    input: CreateConsumptionEstimateRow,
    runner: Querier = postgresService,
  ): Promise<MedicationConsumptionEstimate> {
    const { rows } = await runner.query(
      `INSERT INTO medication_consumption_estimates (
         recurring_plan_id,
         prescription_item_id,
         patient_id,
         estimated_quantity_remaining,
         estimated_days_remaining,
         estimated_run_out_date,
         estimate_source
       )
       VALUES ($1, $2, $3, $4, $5, $6::date, $7)
       RETURNING ${COLUMNS}`,
      [
        input.recurringPlanId,
        input.prescriptionItemId,
        input.patientId,
        input.estimatedQuantityRemaining,
        input.estimatedDaysRemaining,
        input.estimatedRunOutDate,
        input.estimateSource,
      ],
    );
    if (rows.length === 0) {
      throw new Error(
        "medication_consumption_estimates.create: insert returned no row",
      );
    }
    return rowToEstimate(rows[0] as Record<string, unknown>);
  }

  /**
   * Latest estimate for a given plan. Returns null when no estimate
   * has been computed yet (typical immediately after plan creation,
   * before the first dispense).
   */
  async getLatestForPlan(
    recurringPlanId: string,
    runner: Querier = postgresService,
  ): Promise<MedicationConsumptionEstimate | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM medication_consumption_estimates
        WHERE recurring_plan_id = $1
        ORDER BY computed_at DESC
        LIMIT 1`,
      [recurringPlanId],
    );
    if (rows.length === 0) return null;
    return rowToEstimate(rows[0] as Record<string, unknown>);
  }

  async listForPlan(
    recurringPlanId: string,
    limit = 50,
  ): Promise<MedicationConsumptionEstimate[]> {
    const { rows } = await postgresService.query(
      `SELECT ${COLUMNS}
         FROM medication_consumption_estimates
        WHERE recurring_plan_id = $1
        ORDER BY computed_at DESC
        LIMIT $2`,
      [recurringPlanId, limit],
    );
    return (rows as Record<string, unknown>[]).map(rowToEstimate);
  }
}

export const consumptionEstimateRepository = new ConsumptionEstimateRepository();

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

function toIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toIsoDate(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) {
    const yyyy = v.getUTCFullYear();
    const mm = String(v.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(v.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  const s = String(v);
  return s.length > 10 ? s.slice(0, 10) : s;
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  return Number(v);
}

function rowToEstimate(
  row: Record<string, unknown>,
): MedicationConsumptionEstimate {
  return {
    id: String(row.id),
    recurringPlanId: String(row.recurring_plan_id),
    prescriptionItemId: String(row.prescription_item_id),
    patientId: String(row.patient_id),
    estimatedQuantityRemaining: toNumber(row.estimated_quantity_remaining),
    estimatedDaysRemaining: toNumber(row.estimated_days_remaining),
    estimatedRunOutDate: toIsoDate(row.estimated_run_out_date) ?? "",
    estimateSource: String(row.estimate_source) as ConsumptionEstimateSource,
    computedAt: toIso(row.computed_at) ?? "",
    createdAt: toIso(row.created_at) ?? "",
  };
}
