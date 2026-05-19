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
  "ema-sample.json",
);

export class EmaMedicationAdapter implements MedicationDataSourceAdapter {
  readonly sourceSystem = "EMA" as const;
  readonly displayName = "EMA medicines (fixture)";

  isEnabled(): boolean {
    return true;
  }

  defaultSourceVersion(): string {
    return "fixture-ema-v1";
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
      records: records.map((r) => ({ ...r, sourceSystem: "EMA" })),
    };
  }

  async hashRecord(record: NormalizedMedicationRecord): Promise<string> {
    return await hashMedicationRecord(record);
  }
}

export const emaMedicationAdapter = new EmaMedicationAdapter();
