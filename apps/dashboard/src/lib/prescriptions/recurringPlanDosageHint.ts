/**
 * Client-side mirror of consumption eligibility for recurring plan UI hints.
 */

import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";
import type { StructuredDosage } from "@/lib/prescriptions/structuredDosage";

export type RecurringDosageHint = {
  canEstimate: boolean;
  requiresManualReview: boolean;
};

function deriveFrequencyPerDay(s: StructuredDosage): number | null {
  const f = s.frequency;
  if (!f) return null;
  if (f.type === "daily_count") return f.count;
  if (f.type === "interval" && f.unit === "hour" && f.every > 0) {
    return 24 / f.every;
  }
  if (f.type === "prn" && f.maxPerDay) return f.maxPerDay;
  return null;
}

export function extractConsumptionHint(item: ApiPrescriptionItem): RecurringDosageHint {
  const requiresManualReview = item.structuredDosage?.requiresManualReview === true;
  let freq = item.frequencyPerDay;
  if ((freq == null || freq <= 0) && item.structuredDosage) {
    freq = deriveFrequencyPerDay(item.structuredDosage) ?? null;
  }
  return {
    canEstimate: Boolean(freq != null && freq > 0),
    requiresManualReview,
  };
}
