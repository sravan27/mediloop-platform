/**
 * Display helpers for refill scheduling hints (dashboard).
 */

export type SchedulingConfidence =
  | "high"
  | "medium"
  | "low"
  | "manual_review";

export interface ApiRefillSchedulingHint {
  nextRefillDueDate: string | null;
  estimatedRunOutDate: string | null;
  confidence: SchedulingConfidence;
  reasonCodes: string[];
  manualReviewRequired: boolean;
  unitsPerDay: number | null;
  daysSupply: number | null;
  reminderBufferDays: number;
  nextCycleEligibleDate: string | null;
}

const CONFIDENCE_LABEL: Record<SchedulingConfidence, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
  manual_review: "Manual review",
};

const CONFIDENCE_CLASS: Record<SchedulingConfidence, string> = {
  high: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-orange-100 text-orange-800",
  manual_review: "bg-slate-200 text-slate-800",
};

export function schedulingConfidenceLabel(
  confidence: SchedulingConfidence,
): string {
  return CONFIDENCE_LABEL[confidence] ?? confidence;
}

export function schedulingConfidenceClass(
  confidence: SchedulingConfidence,
): string {
  return CONFIDENCE_CLASS[confidence] ?? CONFIDENCE_CLASS.manual_review;
}

export function formatSchedulingDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso.slice(0, 10)).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}
