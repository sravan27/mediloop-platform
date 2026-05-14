/**
 * MedicationRefillPolicyRepository (Phase B — PR 12).
 *
 * Thin DAO for `medication_refill_policy` (migration 084). Resolver
 * lookups by drug_code OR generic_group_code; admin CRUD; nothing
 * fancy.
 *
 * The resolver service (`refillBufferResolver`) is what actually
 * collapses NULL columns into defaults — the repo only persists +
 * reads the raw row.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { MedicationRefillPolicy } from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

const COLS = `
  id::text                              AS id,
  generic_group_code,
  drug_code,
  reminder_buffer_days,
  doctor_approval_buffer_days,
  pharmacy_preparation_buffer_days,
  delivery_buffer_days,
  safety_margin_days,
  is_controlled_substance,
  is_cold_chain,
  notes,
  created_at,
  updated_at
`;

function rowToPolicy(row: Record<string, unknown>): MedicationRefillPolicy {
  const toIntOrNull = (v: unknown): number | null =>
    v == null ? null : Number(v);
  return {
    id: String(row.id),
    genericGroupCode: row.generic_group_code == null
      ? null
      : String(row.generic_group_code),
    drugCode: row.drug_code == null ? null : String(row.drug_code),
    reminderBufferDays: toIntOrNull(row.reminder_buffer_days),
    doctorApprovalBufferDays: toIntOrNull(row.doctor_approval_buffer_days),
    pharmacyPreparationBufferDays: toIntOrNull(
      row.pharmacy_preparation_buffer_days,
    ),
    deliveryBufferDays: toIntOrNull(row.delivery_buffer_days),
    safetyMarginDays: toIntOrNull(row.safety_margin_days),
    isControlledSubstance: Boolean(row.is_controlled_substance),
    isColdChain: Boolean(row.is_cold_chain),
    notes: row.notes == null ? null : String(row.notes),
    createdAt: row.created_at ? String(row.created_at) : "",
    updatedAt: row.updated_at ? String(row.updated_at) : "",
  };
}

export interface UpsertMedicationRefillPolicyInput {
  genericGroupCode?: string | null;
  drugCode?: string | null;
  reminderBufferDays?: number | null;
  doctorApprovalBufferDays?: number | null;
  pharmacyPreparationBufferDays?: number | null;
  deliveryBufferDays?: number | null;
  safetyMarginDays?: number | null;
  isControlledSubstance?: boolean;
  isColdChain?: boolean;
  notes?: string | null;
}

export class MedicationRefillPolicyRepository {
  constructor(
    private readonly db: Querier = postgresService as unknown as Querier,
  ) {}

  /**
   * Resolver lookup. Picks the most-specific row available:
   *   1. drug_code === drugCode  (exact match)
   *   2. generic_group_code === genericGroupCode
   *
   * Returns `null` when nothing matches — the resolver then uses
   * pure defaults.
   */
  async findApplicable(input: {
    drugCode?: string | null;
    genericGroupCode?: string | null;
  }): Promise<MedicationRefillPolicy | null> {
    const drug = input.drugCode ?? null;
    const generic = input.genericGroupCode ?? null;
    if (drug == null && generic == null) return null;

    // Prefer drug-specific over generic via the ORDER BY priority.
    const { rows } = await this.db.query(
      `SELECT ${COLS},
              CASE WHEN drug_code = $1 THEN 0 ELSE 1 END AS priority
         FROM medication_refill_policy
         WHERE (drug_code = $1 AND $1 IS NOT NULL)
            OR (generic_group_code = $2 AND $2 IS NOT NULL)
         ORDER BY priority ASC
         LIMIT 1`,
      [drug, generic],
    );
    if (rows.length === 0) return null;
    return rowToPolicy(rows[0]);
  }

  async listAll(): Promise<MedicationRefillPolicy[]> {
    const { rows } = await this.db.query(
      `SELECT ${COLS} FROM medication_refill_policy ORDER BY drug_code NULLS LAST, generic_group_code`,
    );
    return rows.map(rowToPolicy);
  }

  /**
   * Upsert by match key. `drug_code` wins over `generic_group_code`
   * if both are supplied (the partial unique indexes guarantee at
   * most one row per match key).
   */
  async upsert(
    input: UpsertMedicationRefillPolicyInput,
    runner?: Querier,
  ): Promise<MedicationRefillPolicy> {
    const exec = runner ?? this.db;
    if (input.drugCode == null && input.genericGroupCode == null) {
      throw new Error(
        "medication_refill_policy upsert requires drugCode OR genericGroupCode",
      );
    }
    const conflictTarget = input.drugCode != null
      ? "(drug_code) WHERE drug_code IS NOT NULL"
      : "(generic_group_code) WHERE generic_group_code IS NOT NULL";
    const { rows } = await exec.query(
      `INSERT INTO medication_refill_policy (
         generic_group_code,
         drug_code,
         reminder_buffer_days,
         doctor_approval_buffer_days,
         pharmacy_preparation_buffer_days,
         delivery_buffer_days,
         safety_margin_days,
         is_controlled_substance,
         is_cold_chain,
         notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT ${conflictTarget} DO UPDATE SET
         generic_group_code              = EXCLUDED.generic_group_code,
         drug_code                       = EXCLUDED.drug_code,
         reminder_buffer_days            = EXCLUDED.reminder_buffer_days,
         doctor_approval_buffer_days     = EXCLUDED.doctor_approval_buffer_days,
         pharmacy_preparation_buffer_days = EXCLUDED.pharmacy_preparation_buffer_days,
         delivery_buffer_days            = EXCLUDED.delivery_buffer_days,
         safety_margin_days              = EXCLUDED.safety_margin_days,
         is_controlled_substance         = EXCLUDED.is_controlled_substance,
         is_cold_chain                   = EXCLUDED.is_cold_chain,
         notes                           = EXCLUDED.notes,
         updated_at                      = now()
       RETURNING ${COLS}`,
      [
        input.genericGroupCode ?? null,
        input.drugCode ?? null,
        input.reminderBufferDays ?? null,
        input.doctorApprovalBufferDays ?? null,
        input.pharmacyPreparationBufferDays ?? null,
        input.deliveryBufferDays ?? null,
        input.safetyMarginDays ?? null,
        input.isControlledSubstance ?? false,
        input.isColdChain ?? false,
        input.notes ?? null,
      ],
    );
    if (rows.length === 0) {
      throw new Error("medication_refill_policy upsert returned no row");
    }
    return rowToPolicy(rows[0]);
  }
}

export const medicationRefillPolicyRepository =
  new MedicationRefillPolicyRepository();
