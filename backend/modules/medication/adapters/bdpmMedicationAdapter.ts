import { dirname, join } from "jsr:@std/path";
import { fromFileUrl } from "jsr:@std/path/from-file-url";
import type {
  MedicationDataSourceAdapter,
  MedicationDataSourceParseResult,
} from "./medicationDataSourceAdapter.ts";
import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";
import { hashMedicationRecord } from "../services/medicationRecordHash.ts";

const DEFAULT_FIXTURE = join(
  dirname(fromFileUrl(import.meta.url)),
  "..",
  "fixtures",
  "bdpm-sample.json",
);

function readFlag(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").toLowerCase();
  return v === "1" || v === "true";
}

export class BdpmMedicationAdapter implements MedicationDataSourceAdapter {
  readonly sourceSystem = "BDPM" as const;
  readonly displayName = "France BDPM (fixture)";

  isEnabled(): boolean {
    return readFlag("MEDICATION_IMPORT_BDPM_ENABLED") || true;
  }

  defaultSourceVersion(): string {
    return "fixture-bdpm-v1";
  }

  async parseFromFixtures(input: {
    fixturePath?: string;
    records?: NormalizedMedicationRecord[];
  }): Promise<MedicationDataSourceParseResult> {
    let records = input.records;
    if (!records) {
      const path = input.fixturePath ?? DEFAULT_FIXTURE;
      const text = await Deno.readTextFile(path);
      records = JSON.parse(text) as NormalizedMedicationRecord[];
    }
    return {
      sourceVersion: this.defaultSourceVersion(),
      records: records.map((r) => ({ ...r, sourceSystem: "BDPM" })),
    };
  }

  async hashRecord(record: NormalizedMedicationRecord): Promise<string> {
    return await hashMedicationRecord(record);
  }
}

export const bdpmMedicationAdapter = new BdpmMedicationAdapter();
