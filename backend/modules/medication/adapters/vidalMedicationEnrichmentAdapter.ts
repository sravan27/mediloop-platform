/**
 * VIDAL enrichment placeholder — NOT integrated in Phase 1.
 */

import type { MedicationSourceSystem } from "../types/normalizedMedication.ts";

export type VidalEnrichmentStatus = "unavailable" | "enriched" | "skipped";

export interface VidalEnrichmentResult {
  status: VidalEnrichmentStatus;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface VidalMedicationEnrichmentAdapter {
  readonly sourceSystem: Extract<MedicationSourceSystem, "VIDAL">;
  isEnabled(): boolean;
  enrich(_catalogId: string): Promise<VidalEnrichmentResult>;
}

export class DisabledVidalMedicationEnrichmentAdapter
  implements VidalMedicationEnrichmentAdapter {
  readonly sourceSystem = "VIDAL" as const;

  isEnabled(): boolean {
    return false;
  }

  async enrich(_catalogId: string): Promise<VidalEnrichmentResult> {
    return {
      status: "unavailable",
      message: "VIDAL enrichment is not enabled. No API calls are made.",
    };
  }
}

export const vidalMedicationEnrichmentAdapter =
  new DisabledVidalMedicationEnrichmentAdapter();
