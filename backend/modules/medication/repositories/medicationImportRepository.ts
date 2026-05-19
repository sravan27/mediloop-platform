import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  MedicationImportBatchStats,
  MedicationSourceRecordApplyStatus,
  MedicationSourceSystem,
  NormalizedMedicationRecord,
} from "../types/normalizedMedication.ts";

type Querier = Pick<QueryRunner, "query">;

export interface ImportBatchRow {
  id: string;
  sourceSystem: MedicationSourceSystem;
  sourceVersion: string;
  dryRun: boolean;
  status: string;
  stats: MedicationImportBatchStats;
}

export class MedicationImportRepository {
  async createBatch(
    input: {
      sourceSystem: MedicationSourceSystem;
      sourceVersion: string;
      dryRun: boolean;
      createdBy?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<ImportBatchRow> {
    const { rows } = await runner.query(
      `INSERT INTO medication_import_batches (
         source_system, source_version, dry_run, created_by, status
       ) VALUES ($1, $2, $3, $4, 'running')
       RETURNING id::text AS id, source_system, source_version, dry_run, status,
                 stats`,
      [
        input.sourceSystem,
        input.sourceVersion,
        input.dryRun,
        input.createdBy ?? null,
      ],
    );
    return rowToBatch(rows[0] as Record<string, unknown>);
  }

  async completeBatch(
    batchId: string,
    input: {
      status: "completed" | "failed";
      stats: MedicationImportBatchStats;
      errorSummary?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE medication_import_batches
          SET status = $2,
              stats = $3::jsonb,
              error_summary = $4,
              completed_at = now()
        WHERE id = $1`,
      [
        batchId,
        input.status,
        JSON.stringify(input.stats),
        input.errorSummary ?? null,
      ],
    );
  }

  async findLatestSourceHash(
    sourceSystem: MedicationSourceSystem,
    sourceIdentifier: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT content_hash
         FROM medication_source_records
        WHERE source_system = $1
          AND source_identifier = $2
          AND apply_status IN ('applied', 'skipped')
        ORDER BY created_at DESC
        LIMIT 1`,
      [sourceSystem, sourceIdentifier],
    );
    if (!rows.length) return null;
    return String((rows[0] as { content_hash: string }).content_hash);
  }

  async insertSourceRecord(
    input: {
      importBatchId: string;
      sourceSystem: MedicationSourceSystem;
      sourceIdentifier: string;
      contentHash: string;
      normalizedRecord: NormalizedMedicationRecord;
      applyStatus: MedicationSourceRecordApplyStatus;
      medicationCatalogId?: string | null;
      errorMessage?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO medication_source_records (
         import_batch_id, source_system, source_identifier,
         content_hash, normalized_record, apply_status,
         medication_catalog_id, error_message
       ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       ON CONFLICT (source_system, source_identifier, content_hash) DO NOTHING`,
      [
        input.importBatchId,
        input.sourceSystem,
        input.sourceIdentifier,
        input.contentHash,
        JSON.stringify(input.normalizedRecord),
        input.applyStatus,
        input.medicationCatalogId ?? null,
        input.errorMessage ?? null,
      ],
    );
  }

  async upsertCatalogFromNormalized(
    record: NormalizedMedicationRecord,
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<{ id: string; action: "inserted" | "updated" }> {
    const displayName = record.normalizedDisplayName ?? record.name;
    const { rows } = await runner.query(
      `INSERT INTO medication_catalog (
         code, code_system, name,
         active_substance, dosage_form, strength, route,
         box_size, unit, generic_group_code,
         is_generic, is_controlled, requires_secure_flow,
         country_code, reimbursement_rate, metadata, source,
         source_system, source_identifier, atc_code,
         normalized_display_name, brand_name, generic_name,
         prescription_required, marketing_authorization_status,
         package_unit_count, package_unit_type, ema_product_number,
         language, import_batch_id, is_active
       ) VALUES (
         $1, $2, $3,
         $4, $5, $6, $7,
         $8, $9, $10,
         $11, $12, $13,
         $14, $15, $16::jsonb, $17,
         $18, $19, $20,
         $21, $22, $23,
         $24, $25,
         $26, $27, $28,
         $29, $30, COALESCE($31, true)
       )
       ON CONFLICT (code, code_system) DO UPDATE SET
         name = EXCLUDED.name,
         active_substance = EXCLUDED.active_substance,
         dosage_form = EXCLUDED.dosage_form,
         strength = EXCLUDED.strength,
         route = EXCLUDED.route,
         box_size = EXCLUDED.box_size,
         unit = EXCLUDED.unit,
         generic_group_code = EXCLUDED.generic_group_code,
         is_generic = EXCLUDED.is_generic,
         is_controlled = GREATEST(medication_catalog.is_controlled, EXCLUDED.is_controlled),
         requires_secure_flow = GREATEST(
           medication_catalog.requires_secure_flow, EXCLUDED.requires_secure_flow
         ),
         country_code = COALESCE(EXCLUDED.country_code, medication_catalog.country_code),
         reimbursement_rate = COALESCE(
           EXCLUDED.reimbursement_rate, medication_catalog.reimbursement_rate
         ),
         metadata = medication_catalog.metadata || EXCLUDED.metadata,
         source = EXCLUDED.source,
         source_system = EXCLUDED.source_system,
         source_identifier = EXCLUDED.source_identifier,
         atc_code = COALESCE(EXCLUDED.atc_code, medication_catalog.atc_code),
         normalized_display_name = EXCLUDED.normalized_display_name,
         brand_name = COALESCE(EXCLUDED.brand_name, medication_catalog.brand_name),
         generic_name = COALESCE(EXCLUDED.generic_name, medication_catalog.generic_name),
         prescription_required = GREATEST(
           medication_catalog.prescription_required, EXCLUDED.prescription_required
         ),
         marketing_authorization_status = COALESCE(
           EXCLUDED.marketing_authorization_status,
           medication_catalog.marketing_authorization_status
         ),
         package_unit_count = COALESCE(
           EXCLUDED.package_unit_count, medication_catalog.package_unit_count
         ),
         package_unit_type = COALESCE(
           EXCLUDED.package_unit_type, medication_catalog.package_unit_type
         ),
         ema_product_number = COALESCE(
           EXCLUDED.ema_product_number, medication_catalog.ema_product_number
         ),
         language = COALESCE(EXCLUDED.language, medication_catalog.language),
         import_batch_id = EXCLUDED.import_batch_id,
         is_active = COALESCE(EXCLUDED.is_active, medication_catalog.is_active),
         updated_at = now()
       RETURNING id::text AS id, (xmax = 0) AS inserted`,
      [
        record.code,
        record.codeSystem,
        record.name,
        record.activeSubstance ?? null,
        record.dosageForm ?? null,
        record.strength ?? null,
        record.route ?? null,
        record.boxSize ?? null,
        record.unit ?? null,
        record.genericGroupCode ?? null,
        record.isGeneric ?? false,
        record.isControlled ?? false,
        record.requiresSecureFlow ?? false,
        record.countryCode ?? null,
        record.reimbursementRate ?? null,
        JSON.stringify(record.metadata ?? {}),
        record.sourceSystem.toLowerCase(),
        record.sourceSystem,
        record.sourceIdentifier,
        record.atcCode ?? null,
        displayName,
        record.brandName ?? null,
        record.genericName ?? null,
        record.prescriptionRequired ?? false,
        record.marketingAuthorizationStatus ?? null,
        record.packageUnitCount ?? null,
        record.packageUnitType ?? null,
        record.emaProductNumber ?? null,
        record.language ?? null,
        batchId,
        record.isActive ?? true,
      ],
    );
    const row = rows[0] as { id: string; inserted: boolean };
    return {
      id: String(row.id),
      action: row.inserted ? "inserted" : "updated",
    };
  }

  async findCatalogByCode(
    code: string,
    codeSystem: string,
    runner: Querier = postgresService,
  ): Promise<{ id: string; contentHashHint: string | null } | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS id, metadata->>'lastContentHash' AS content_hash_hint
         FROM medication_catalog
        WHERE code = $1 AND code_system = $2
        LIMIT 1`,
      [code, codeSystem],
    );
    if (!rows.length) return null;
    const r = rows[0] as Record<string, unknown>;
    return {
      id: String(r.id),
      contentHashHint: r.content_hash_hint == null
        ? null
        : String(r.content_hash_hint),
    };
  }
}

function rowToBatch(row: Record<string, unknown>): ImportBatchRow {
  const stats = row.stats;
  return {
    id: String(row.id),
    sourceSystem: String(row.source_system) as MedicationSourceSystem,
    sourceVersion: String(row.source_version),
    dryRun: Boolean(row.dry_run),
    status: String(row.status),
    stats: typeof stats === "object" && stats != null
      ? stats as MedicationImportBatchStats
      : {
        parsed: 0,
        inserted: 0,
        updated: 0,
        skipped: 0,
        conflicts: 0,
        errors: 0,
      },
  };
}

export const medicationImportRepository = new MedicationImportRepository();
