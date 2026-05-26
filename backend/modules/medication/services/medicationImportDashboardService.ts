/**
 * Superadmin dashboard — BDPM zip upload + async apply / sync dry-run.
 */

import { bdpmMedicationAdapter } from "../adapters/bdpmMedicationAdapter.ts";
import { medicationImportRepository } from "../repositories/medicationImportRepository.ts";
import {
  medicationImportService,
  type MedicationImportService,
} from "./medicationImportService.ts";
import type { MedicationImportReport } from "../types/normalizedMedication.ts";
import {
  extractBdpmZipToTempDir,
  safeRemoveDir,
} from "./bdpmArchiveExtract.ts";

export type DashboardBdpmImportMode = "dry_run" | "apply";

export interface DashboardBdpmImportInput {
  zipBytes: Uint8Array;
  sourceVersion: string;
  mode: DashboardBdpmImportMode;
  createdBy: string;
  limit?: number;
  chunkSize?: number;
  disableOutbox?: boolean;
}

export interface DashboardBdpmImportStarted {
  batchId: string;
  status: "running";
  mode: "apply";
  message: string;
}

const inFlight = new Set<string>();

export class MedicationImportDashboardService {
  constructor(
    private readonly importService: MedicationImportService = medicationImportService,
    private readonly repo = medicationImportRepository,
  ) {}

  async startApplyImport(
    input: DashboardBdpmImportInput,
  ): Promise<DashboardBdpmImportStarted> {
    const sourceVersion = normalizeSourceVersion(input.sourceVersion);
    const batch = await this.repo.createBatch({
      sourceSystem: "BDPM",
      sourceVersion,
      dryRun: false,
      createdBy: input.createdBy,
    });

    if (inFlight.has(batch.id)) {
      throw new Error("Import already running for this batch.");
    }
    inFlight.add(batch.id);

    void this.runApplyJob(batch.id, input, sourceVersion)
      .catch((err) => console.error("[medication-import-dashboard]", err))
      .finally(() => inFlight.delete(batch.id));

    return {
      batchId: batch.id,
      status: "running",
      mode: "apply",
      message:
        "Import started. Refresh batch list or open batch detail for progress.",
    };
  }

  async runDryRunImport(
    input: DashboardBdpmImportInput,
  ): Promise<MedicationImportReport> {
    const sourceVersion = normalizeSourceVersion(input.sourceVersion);
    const { tempRoot, fileDir } = await extractBdpmZipToTempDir(input.zipBytes);
    try {
      return await this.importService.runImport(bdpmMedicationAdapter, {
        fileDir,
        sourceVersion,
        dryRun: true,
        createdBy: input.createdBy,
        limit: input.limit,
        chunkSize: input.chunkSize,
        disableOutbox: input.disableOutbox ?? true,
        onlyActive: true,
      });
    } finally {
      await safeRemoveDir(tempRoot);
    }
  }

  private async runApplyJob(
    batchId: string,
    input: DashboardBdpmImportInput,
    sourceVersion: string,
  ): Promise<void> {
    let tempRoot: string | null = null;
    try {
      const extracted = await extractBdpmZipToTempDir(input.zipBytes);
      tempRoot = extracted.tempRoot;

      await this.importService.runImport(bdpmMedicationAdapter, {
        fileDir: extracted.fileDir,
        sourceVersion,
        dryRun: false,
        batchId,
        createdBy: input.createdBy,
        limit: input.limit,
        chunkSize: input.chunkSize,
        disableOutbox: input.disableOutbox ?? true,
        onlyActive: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.repo.failBatch(
        batchId,
        message.slice(0, 2000),
      );
    } finally {
      if (tempRoot) await safeRemoveDir(tempRoot);
    }
  }
}

function normalizeSourceVersion(raw: string): string {
  const v = raw.trim();
  if (v) return v;
  const d = new Date().toISOString().slice(0, 10);
  return `bdpm-${d}`;
}

export const medicationImportDashboardService =
  new MedicationImportDashboardService();
