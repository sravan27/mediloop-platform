import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  MedicationImportBatchStats,
  MedicationSourceRecordApplyStatus,
  MedicationSourceSystem,
  NormalizedMedicationRecord,
} from "../types/normalizedMedication.ts";
import {
  deriveCatalogMarketplaceProfile,
  regulatoryInputFromNormalizedRecord,
} from "../services/medicationCatalogMarketplaceProfile.ts";

type Querier = Pick<QueryRunner, "query">;

export interface ImportBatchRow {
  id: string;
  sourceSystem: MedicationSourceSystem;
  sourceVersion: string;
  dryRun: boolean;
  status: string;
  stats: MedicationImportBatchStats;
}

export interface ImportBatchDetailRow extends ImportBatchRow {
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string | null;
}

export interface SourceRecordRow {
  id: string;
  sourceSystem: MedicationSourceSystem;
  sourceIdentifier: string;
  contentHash: string;
  normalizedRecord: NormalizedMedicationRecord;
  applyStatus: MedicationSourceRecordApplyStatus;
  medicationCatalogId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

/** Catalog row tied to an import batch (for rollback preview / apply). */
export interface CatalogRowForBatchRollback {
  id: string;
  code: string;
  codeSystem: string;
  name: string;
  isActive: boolean;
  marketingAuthorizationStatus: string | null;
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

  async touchBatchRunning(
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE medication_import_batches
          SET status = 'running', completed_at = NULL
        WHERE id = $1`,
      [batchId],
    );
  }

  async updateBatchProgress(
    batchId: string,
    stats: MedicationImportBatchStats,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE medication_import_batches
          SET stats = $2::jsonb
        WHERE id = $1`,
      [batchId, JSON.stringify(stats)],
    );
  }

  async failBatch(
    batchId: string,
    errorSummary: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE medication_import_batches
          SET status = 'failed',
              error_summary = $2,
              completed_at = now()
        WHERE id = $1`,
      [batchId, errorSummary],
    );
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
    const profile = deriveCatalogMarketplaceProfile(
      regulatoryInputFromNormalizedRecord(record),
    );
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
         language, import_batch_id, is_active,
         is_otc, is_parapharmacy, is_marketplace_eligible, marketplace_block_reason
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
         $29, $30, COALESCE($31, true),
         $32, $33, $34, $35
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
         is_otc = EXCLUDED.is_otc,
         is_parapharmacy = EXCLUDED.is_parapharmacy,
         is_marketplace_eligible = EXCLUDED.is_marketplace_eligible,
         marketplace_block_reason = EXCLUDED.marketplace_block_reason,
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
        profile.isOtc,
        profile.isParapharmacy,
        profile.isMarketplaceEligible,
        profile.marketplaceBlockReason,
      ],
    );
    const row = rows[0] as { id: string; inserted: boolean };
    return {
      id: String(row.id),
      action: row.inserted ? "inserted" : "updated",
    };
  }

  async listBatches(
    input: { limit?: number; offset?: number; sourceSystem?: MedicationSourceSystem },
    runner: Querier = postgresService,
  ): Promise<{ batches: ImportBatchDetailRow[]; total: number }> {
    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    const offset = Math.max(input.offset ?? 0, 0);
    const params: unknown[] = [];
    let where = "";
    if (input.sourceSystem) {
      params.push(input.sourceSystem);
      where = `WHERE source_system = $${params.length}`;
    }
    const countSql =
      `SELECT COUNT(*)::text AS total FROM medication_import_batches ${where}`;
    const listSql = `SELECT id::text AS id, source_system, source_version, dry_run, status,
                            stats, error_summary, started_at, completed_at, created_by
                       FROM medication_import_batches
                       ${where}
                      ORDER BY started_at DESC
                      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const [{ rows: countRows }, { rows }] = await Promise.all([
      runner.query(countSql, input.sourceSystem ? [input.sourceSystem] : []),
      runner.query(listSql, params),
    ]);

    return {
      total: Number((countRows[0] as { total: string }).total),
      batches: rows.map((r) => rowToBatchDetail(r as Record<string, unknown>)),
    };
  }

  async getBatchById(
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<ImportBatchDetailRow | null> {
    const { rows } = await runner.query(
      `SELECT id::text AS id, source_system, source_version, dry_run, status,
              stats, error_summary, started_at, completed_at, created_by
         FROM medication_import_batches
        WHERE id = $1`,
      [batchId],
    );
    if (!rows.length) return null;
    return rowToBatchDetail(rows[0] as Record<string, unknown>);
  }

  async listSourceRecordsForBatch(
    batchId: string,
    input: {
      applyStatus?: MedicationSourceRecordApplyStatus;
      limit?: number;
      offset?: number;
    } = {},
    runner: Querier = postgresService,
  ): Promise<{ records: SourceRecordRow[]; total: number }> {
    const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
    const offset = Math.max(input.offset ?? 0, 0);
    const params: unknown[] = [batchId];
    let where = "WHERE import_batch_id = $1";
    if (input.applyStatus) {
      params.push(input.applyStatus);
      where += ` AND apply_status = $${params.length}`;
    }
    const countParams = [...params];
    const listParams = [...params, limit, offset];

    const [{ rows: countRows }, { rows }] = await Promise.all([
      runner.query(
        `SELECT COUNT(*)::text AS total FROM medication_source_records ${where}`,
        countParams,
      ),
      runner.query(
        `SELECT id::text AS id, source_system, source_identifier, content_hash,
                normalized_record, apply_status, medication_catalog_id::text,
                error_message, created_at
           FROM medication_source_records
           ${where}
          ORDER BY created_at DESC
          LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams,
      ),
    ]);

    return {
      total: Number((countRows[0] as { total: string }).total),
      records: rows.map((r) => rowToSourceRecord(r as Record<string, unknown>)),
    };
  }

  async listConflictsForBatch(
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<SourceRecordRow[]> {
    const { records } = await this.listSourceRecordsForBatch(batchId, {
      applyStatus: "conflict",
      limit: 500,
      offset: 0,
    }, runner);
    return records;
  }

  async countAppliedSourceRecordsForBatch(
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<number> {
    const { rows } = await runner.query(
      `SELECT COUNT(*)::text AS total
         FROM medication_source_records
        WHERE import_batch_id = $1
          AND apply_status = 'applied'`,
      [batchId],
    );
    return Number((rows[0] as { total: string }).total);
  }

  /**
   * Catalog rows linked to a batch via applied source records or import_batch_id.
   */
  async listCatalogRowsForBatchRollback(
    batchId: string,
    runner: Querier = postgresService,
  ): Promise<CatalogRowForBatchRollback[]> {
    const { rows } = await runner.query(
      `SELECT DISTINCT mc.id::text AS id,
              mc.code,
              mc.code_system,
              mc.name,
              mc.is_active,
              mc.marketing_authorization_status
         FROM medication_catalog mc
        WHERE mc.id IN (
                SELECT medication_catalog_id
                  FROM medication_source_records
                 WHERE import_batch_id = $1
                   AND apply_status = 'applied'
                   AND medication_catalog_id IS NOT NULL
                UNION
                SELECT id FROM medication_catalog WHERE import_batch_id = $1
              )
        ORDER BY mc.code_system, mc.code`,
      [batchId],
    );
    return rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        code: String(row.code),
        codeSystem: String(row.code_system),
        name: String(row.name),
        isActive: Boolean(row.is_active),
        marketingAuthorizationStatus: row.marketing_authorization_status == null
          ? null
          : String(row.marketing_authorization_status),
      };
    });
  }

  /**
   * Soft-deactivate catalog rows (no DELETE). Preserves fhir_resource_links and source records.
   */
  async deactivateCatalogRowsByIds(
    input: {
      catalogIds: string[];
      importBatchId: string;
      reason: string;
    },
    runner: Querier = postgresService,
  ): Promise<CatalogRowForBatchRollback[]> {
    if (input.catalogIds.length === 0) return [];

    const rollbackMeta = JSON.stringify({
      importBatchId: input.importBatchId,
      reason: input.reason,
      deactivatedAt: new Date().toISOString(),
    });

    const { rows } = await runner.query(
      `UPDATE medication_catalog
          SET is_active = false,
              marketing_authorization_status = 'withdrawn',
              metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                'rollbackDeactivation', $3::jsonb
              ),
              updated_at = now()
        WHERE id = ANY($1::uuid[])
          AND is_active = true
        RETURNING id::text AS id, code, code_system, name, is_active,
                  marketing_authorization_status`,
      [input.catalogIds, rollbackMeta],
    );

    return rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        code: String(row.code),
        codeSystem: String(row.code_system),
        name: String(row.name),
        isActive: Boolean(row.is_active),
        marketingAuthorizationStatus: row.marketing_authorization_status == null
          ? null
          : String(row.marketing_authorization_status),
      };
    });
  }

  async finalizeBatchRollback(
    batchId: string,
    input: {
      stats: MedicationImportBatchStats;
      errorSummary: string;
    },
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE medication_import_batches
          SET status = 'cancelled',
              stats = $2::jsonb,
              error_summary = $3,
              completed_at = COALESCE(completed_at, now())
        WHERE id = $1`,
      [batchId, JSON.stringify(input.stats), input.errorSummary],
    );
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

  /** Re-open a failed apply batch for `--resume-batch` chunked continue. */
  async prepareBatchResume(batchId: string): Promise<ImportBatchRow> {
    const { rows } = await postgresService.query(
      `SELECT id::text AS id, source_system, source_version, dry_run, status, stats
         FROM medication_import_batches
        WHERE id = $1::uuid
        LIMIT 1`,
      [batchId],
    );
    if (!rows.length) {
      throw new Error(`Import batch not found: ${batchId}`);
    }
    const batch = rowToBatch(rows[0] as Record<string, unknown>);
    if (batch.dryRun) {
      throw new Error(`Cannot resume dry-run batch ${batchId}`);
    }
    if (batch.status === "running") {
      throw new Error(
        `Batch ${batchId} is still running; wait for it to fail or complete before resume.`,
      );
    }
    if (batch.status === "completed") {
      throw new Error(
        `Batch ${batchId} already completed; start a new apply instead of resume.`,
      );
    }
    await postgresService.query(
      `UPDATE medication_import_batches
          SET status = 'running',
              completed_at = NULL,
              error_summary = NULL
        WHERE id = $1::uuid`,
      [batchId],
    );
    return batch;
  }

  async listSourceIdentifiersForBatch(batchId: string): Promise<string[]> {
    const { rows } = await postgresService.query(
      `SELECT source_identifier
         FROM medication_source_records
        WHERE import_batch_id = $1::uuid`,
      [batchId],
    );
    return rows.map((r) =>
      String((r as { source_identifier: string }).source_identifier)
    );
  }
}

function rowToBatchDetail(row: Record<string, unknown>): ImportBatchDetailRow {
  const base = rowToBatch(row);
  return {
    ...base,
    errorSummary: row.error_summary == null ? null : String(row.error_summary),
    startedAt: String(row.started_at),
    completedAt: row.completed_at == null ? null : String(row.completed_at),
    createdBy: row.created_by == null ? null : String(row.created_by),
  };
}

function rowToSourceRecord(row: Record<string, unknown>): SourceRecordRow {
  const normalized = row.normalized_record;
  return {
    id: String(row.id),
    sourceSystem: String(row.source_system) as MedicationSourceSystem,
    sourceIdentifier: String(row.source_identifier),
    contentHash: String(row.content_hash),
    normalizedRecord: (typeof normalized === "object" && normalized != null
      ? normalized
      : {}) as NormalizedMedicationRecord,
    applyStatus: String(row.apply_status) as MedicationSourceRecordApplyStatus,
    medicationCatalogId: row.medication_catalog_id == null
      ? null
      : String(row.medication_catalog_id),
    errorMessage: row.error_message == null ? null : String(row.error_message),
    createdAt: String(row.created_at),
  };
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
