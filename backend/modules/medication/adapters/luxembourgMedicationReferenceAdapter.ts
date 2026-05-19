import type {
  MedicationDataSourceAdapter,
  MedicationDataSourceParseResult,
} from "./medicationDataSourceAdapter.ts";
import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";
import { hashMedicationRecord } from "../services/medicationRecordHash.ts";

/**
 * Luxembourg CNS medication / reimbursement reference — stub until
 * a public machine-readable source is confirmed.
 */
export class LuxembourgMedicationReferenceAdapter
  implements MedicationDataSourceAdapter {
  readonly sourceSystem = "CNS_LU" as const;
  readonly displayName = "Luxembourg CNS reference (stub)";

  isEnabled(): boolean {
    const v = (Deno.env.get("MEDICATION_IMPORT_CNS_LU_ENABLED") ?? "")
      .toLowerCase();
    return v === "1" || v === "true";
  }

  defaultSourceVersion(): string {
    return "unavailable";
  }

  async parseFromFixtures(input: {
    fixturePath?: string;
    records?: NormalizedMedicationRecord[];
  }): Promise<MedicationDataSourceParseResult> {
    if (input.records?.length) {
      return {
        sourceVersion: "fixture-cns-lu-v1",
        records: input.records.map((r) => ({ ...r, sourceSystem: "CNS_LU" })),
      };
    }
    if (!this.isEnabled()) {
      return { sourceVersion: "unavailable", records: [] };
    }
    return { sourceVersion: "fixture-cns-lu-v1", records: [] };
  }

  async hashRecord(record: NormalizedMedicationRecord): Promise<string> {
    return await hashMedicationRecord(record);
  }
}

export const luxembourgMedicationReferenceAdapter =
  new LuxembourgMedicationReferenceAdapter();
