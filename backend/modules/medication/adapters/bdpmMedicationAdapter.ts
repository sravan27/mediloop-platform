import { dirname, join } from "jsr:@std/path";
import { fromFileUrl } from "jsr:@std/path/from-file-url";
import type {
  MedicationDataSourceAdapter,
  MedicationDataSourceParseResult,
} from "./medicationDataSourceAdapter.ts";
import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";
import { hashMedicationRecord } from "../services/medicationRecordHash.ts";
import { parseBdpmFlatFileDirectory } from "../parsers/bdpmFlatFileParser.ts";

const DEFAULT_FIXTURE = join(
  dirname(fromFileUrl(import.meta.url)),
  "..",
  "fixtures",
  "bdpm-sample.json",
);

const DEFAULT_FLAT_FIXTURE_DIR = join(
  dirname(fromFileUrl(import.meta.url)),
  "..",
  "fixtures",
  "bdpm-flat-minimal",
);

function readFlag(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").toLowerCase();
  return v === "1" || v === "true";
}

export class BdpmMedicationAdapter implements MedicationDataSourceAdapter {
  readonly sourceSystem = "BDPM" as const;
  readonly displayName = "France BDPM (fixture / flat file)";

  isEnabled(): boolean {
    return readFlag("MEDICATION_IMPORT_BDPM_ENABLED") || true;
  }

  defaultSourceVersion(): string {
    return "fixture-bdpm-v1";
  }

  async parseFromDirectory(input: {
    fileDir: string;
    sourceVersion?: string;
    limit?: number;
  }): Promise<MedicationDataSourceParseResult> {
    const parsed = await parseBdpmFlatFileDirectory({
      fileDir: input.fileDir,
      sourceVersion: input.sourceVersion,
      fileSet: "minimal",
      limit: input.limit,
    });
    return {
      sourceVersion: parsed.sourceVersion,
      records: parsed.records.map((r) => ({ ...r, sourceSystem: "BDPM" })),
      filesProcessed: parsed.filesProcessed,
      warnings: parsed.warnings,
      lineErrors: parsed.lineErrors,
    };
  }

  async parseFromFixtures(input: {
    fixturePath?: string;
    fileDir?: string;
    sourceVersion?: string;
    records?: NormalizedMedicationRecord[];
  }): Promise<MedicationDataSourceParseResult> {
    if (input.fileDir) {
      return await this.parseFromDirectory({
        fileDir: input.fileDir,
        sourceVersion: input.sourceVersion,
      });
    }

    let records = input.records;
    let sourceVersion = input.sourceVersion ?? this.defaultSourceVersion();
    if (!records) {
      const path = input.fixturePath ?? DEFAULT_FIXTURE;
      const text = await Deno.readTextFile(path);
      records = JSON.parse(text) as NormalizedMedicationRecord[];
    }
    return {
      sourceVersion,
      records: records.map((r) => ({ ...r, sourceSystem: "BDPM" })),
    };
  }

  async hashRecord(record: NormalizedMedicationRecord): Promise<string> {
    return await hashMedicationRecord(record);
  }
}

export const bdpmMedicationAdapter = new BdpmMedicationAdapter();

/** Default golden flat-file directory for tests and docs. */
export const BDPM_FLAT_FIXTURE_DIR = DEFAULT_FLAT_FIXTURE_DIR;

export const BDPM_FLAT_CIP_ONLY_DIR = join(
  dirname(fromFileUrl(import.meta.url)),
  "..",
  "fixtures",
  "bdpm-flat-cip-only",
);

export const BDPM_FLAT_MISSING_CIP_DIR = join(
  dirname(fromFileUrl(import.meta.url)),
  "..",
  "fixtures",
  "bdpm-flat-missing-cip",
);
