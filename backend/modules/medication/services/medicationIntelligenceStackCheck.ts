/**
 * Read-only smoke checks for the Medication Intelligence Phase 2 stack.
 * Used by `backend/scripts/check-medication-intelligence-stack.ts` and tests.
 */

import { dirname, fromFileUrl, join } from "jsr:@std/path";
import { bdpmMedicationAdapter, BDPM_FLAT_FIXTURE_DIR } from "../adapters/bdpmMedicationAdapter.ts";
import { loadFhirConfig } from "../../fhir/fhir.config.ts";
import {
  isMedicationFhirMirrorEnabled,
  isMedicationFhirMirrorActive,
} from "../fhir/fhirMedicationMirrorConfig.ts";
import { medicationImportService } from "./medicationImportService.ts";
import { medicationImportBatchDeactivationService } from "./medicationImportBatchDeactivationService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

export interface StackCheckResult {
  label: string;
  ok: boolean;
  detail?: string;
  level: "check" | "info";
}

export interface StackCheckReport {
  results: StackCheckResult[];
  failures: number;
}

/** Repository root (parent of `backend/`). */
export function resolveMedicationIntelligenceRepoRoot(): string {
  return join(
    dirname(fromFileUrl(import.meta.url)),
    "..",
    "..",
    "..",
    "..",
  );
}

export interface StackCheckOptions {
  /** DB querier (defaults to live postgres in CLI). */
  query?: QueryRunner["query"];
  /** Repo root for script path checks (defaults to Deno.cwd()). */
  repoRoot?: string;
  /** Run dry-run import against DB (requires DB). */
  exerciseDryRunImport?: boolean;
  /** Run rollback dry-run when an apply batch exists. */
  exerciseRollbackDryRun?: boolean;
  /** Probe HAPI metadata when FHIR_ENABLED (requires network). */
  probeHapi?: boolean;
}

type QueryFn = QueryRunner["query"];

async function tableExists(
  query: QueryFn,
  tableName: string,
): Promise<boolean> {
  const { rows } = await query(
    `SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = $1`,
    [tableName],
  );
  return rows.length > 0;
}

async function countBatches(query: QueryFn): Promise<number> {
  const { rows } = await query(
    `SELECT COUNT(*)::text AS total FROM medication_import_batches`,
  );
  return Number((rows[0] as { total: string }).total);
}

async function latestApplyBatchId(query: QueryFn): Promise<string | null> {
  const { rows } = await query(
    `SELECT id::text AS id
       FROM medication_import_batches
      WHERE dry_run = false
      ORDER BY started_at DESC
      LIMIT 1`,
  );
  if (!rows.length) return null;
  return String((rows[0] as { id: string }).id);
}

export async function runMedicationIntelligenceStackChecks(
  options: StackCheckOptions = {},
): Promise<StackCheckReport> {
  const results: StackCheckResult[] = [];
  let failures = 0;

  const record = (
    label: string,
    ok: boolean,
    detail?: string,
    level: "check" | "info" = "check",
  ) => {
    results.push({ label, ok, detail, level });
    if (level === "check" && !ok) failures++;
  };

  const repoRoot = options.repoRoot ?? resolveMedicationIntelligenceRepoRoot();
  const query = options.query;

  // --- Schema (no DB required if query omitted) ---
  if (query) {
    const hasBatches = await tableExists(query, "medication_import_batches");
    const hasSource = await tableExists(query, "medication_source_records");
    const { rows: catalogCol } = await query(
      `SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'medication_catalog'
          AND column_name = 'source_system'`,
    );
    record("migration_097 — medication_import_batches", hasBatches);
    record("migration_097 — medication_source_records", hasSource);
    record("migration_097 — medication_catalog extensions", catalogCol.length > 0);

    const { rows: batchProbe } = await query(
      `SELECT COUNT(*)::text AS total FROM medication_import_batches`,
    );
    record(
      "medication_import_batches readable",
      batchProbe.length > 0,
      `count=${(batchProbe[0] as { total: string }).total}`,
    );

    const { rows: sourceProbe } = await query(
      `SELECT COUNT(*)::text AS total FROM medication_source_records`,
    );
    record(
      "medication_source_records readable",
      sourceProbe.length > 0,
      `count=${(sourceProbe[0] as { total: string }).total}`,
    );
  } else {
    record("database checks", false, "no query function provided");
  }

  // --- Static assets ---
  const scripts = [
    "backend/scripts/apply-medication-intelligence-migration.ts",
    "backend/scripts/import-medication-fixtures.ts",
    "backend/scripts/deactivate-medication-import-batch.ts",
    "backend/scripts/check-medication-intelligence-stack.ts",
  ];
  for (const rel of scripts) {
    const path = join(repoRoot, rel);
    let exists = false;
    try {
      await Deno.stat(path);
      exists = true;
    } catch {
      exists = false;
    }
    record(`CLI script present: ${rel}`, exists);
  }

  // --- BDPM parse-only (no DB) ---
  try {
    const parsed = await bdpmMedicationAdapter.parseFromDirectory({
      fileDir: BDPM_FLAT_FIXTURE_DIR,
      sourceVersion: "smoke-check",
    });
    record(
      "BDPM flat-file parser (fixture dir)",
      parsed.records.length > 0,
      `${parsed.records.length} record(s)`,
    );
  } catch (err) {
    record(
      "BDPM flat-file parser (fixture dir)",
      false,
      err instanceof Error ? err.message : String(err),
    );
  }

  try {
    const report = await medicationImportService.runParseOnly(
      bdpmMedicationAdapter,
      { fileDir: BDPM_FLAT_FIXTURE_DIR, sourceVersion: "smoke-check" },
    );
    record(
      "fixture import parse-only path",
      report.stats.parsed > 0,
      `parsed=${report.stats.parsed}`,
    );
  } catch (err) {
    record(
      "fixture import parse-only path",
      false,
      err instanceof Error ? err.message : String(err),
    );
  }

  // --- FHIR flags ---
  const fhir = loadFhirConfig();
  record("FHIR_ENABLED", true, Deno.env.get("FHIR_ENABLED") ?? "(unset → false)", "info");
  record(
    "MEDICATION_FHIR_MIRROR_ENABLED",
    true,
    Deno.env.get("MEDICATION_FHIR_MIRROR_ENABLED") ?? "(unset → false)",
    "info",
  );
  record(
    "medication FHIR mirror active",
    true,
    String(isMedicationFhirMirrorActive()),
    "info",
  );
  record(
    "HAPI_FHIR_BASE_URL",
    true,
    fhir.baseUrl,
    "info",
  );

  if (options.probeHapi && fhir.enabled) {
    try {
      const res = await fetch(`${fhir.baseUrl.replace(/\/$/, "")}/metadata`, {
        headers: fhir.internalToken
          ? { Authorization: `Bearer ${fhir.internalToken}` }
          : undefined,
      });
      record(
        "HAPI metadata endpoint",
        res.ok,
        `HTTP ${res.status}`,
      );
    } catch (err) {
      record(
        "HAPI metadata endpoint",
        false,
        err instanceof Error ? err.message : String(err),
      );
    }
  } else if (fhir.enabled) {
    results.push({
      label: "HAPI metadata endpoint",
      ok: true,
      detail: "skipped (pass --probe-hapi to test)",
      level: "info",
    });
  } else {
    results.push({
      label: "HAPI metadata endpoint",
      ok: true,
      detail: "skipped (FHIR_ENABLED is not true)",
      level: "info",
    });
  }

  record(
    "apply import path",
    true,
    "not exercised by smoke script — run manually with --apply",
    "info",
  );

  // --- DB exercises (non-destructive) ---
  if (query && options.exerciseDryRunImport !== false) {
    const before = await countBatches(query);
    try {
      await medicationImportService.runImport(bdpmMedicationAdapter, {
        dryRun: true,
        fileDir: BDPM_FLAT_FIXTURE_DIR,
        sourceVersion: "smoke-dry-run",
      });
      const after = await countBatches(query);
      record(
        "dry-run import creates no batch rows",
        before === after,
        `batches before=${before} after=${after}`,
      );
    } catch (err) {
      record(
        "dry-run import creates no batch rows",
        false,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  if (query && options.exerciseRollbackDryRun !== false) {
    const batchId = await latestApplyBatchId(query);
    if (!batchId) {
      results.push({
        label: "rollback dry-run",
        ok: true,
        detail: "skipped — no apply batch in database yet",
        level: "info",
      });
    } else {
      try {
        const rollback = await medicationImportBatchDeactivationService.run({
          batchId,
          reason: "smoke-check dry-run",
          dryRun: true,
        });
        record(
          "rollback dry-run",
          rollback.errors.length === 0,
          rollback.errors.join("; ") || `batch=${batchId}`,
        );
      } catch (err) {
        record(
          "rollback dry-run",
          false,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }

  if (!isMedicationFhirMirrorEnabled()) {
    results.push({
      label: "FHIR mirror bulk import",
      ok: true,
      detail: "keep MEDICATION_FHIR_MIRROR_ENABLED=false during large BDPM applies",
      level: "info",
    });
  }

  return { results, failures };
}

export function formatStackCheckReport(report: StackCheckReport): string {
  const lines: string[] = [];
  for (const r of report.results) {
    const icon = r.level === "info" ? "INFO " : r.ok ? "OK   " : "FAIL ";
    const detail = r.detail ? ` — ${r.detail}` : "";
    lines.push(`  ${icon} ${r.label}${detail}`);
  }
  return lines.join("\n");
}
