/**
 * Structured dosage types — mirrors backend schema v1 (dashboard).
 */

export const DOSE_UNITS = [
  "tablet",
  "capsule",
  "caplet",
  "sachet",
  "drop",
  "puff",
  "spray",
  "ml",
  "l",
  "mg",
  "g",
  "microgram",
  "unit",
  "iu",
  "patch",
  "suppository",
  "ampoule",
  "vial",
  "injection",
  "application",
  "cream_application",
  "gel_application",
  "ointment_application",
  "teaspoon",
  "tablespoon",
  "pump",
  "lozenge",
  "film",
  "implant",
  "pessary",
  "enema",
  "solution_dose",
] as const;

export const FREQUENCY_TYPES = [
  "interval",
  "daily_count",
  "weekly_pattern",
  "specific_times",
  "prn",
  "cyclic",
] as const;

export const INTERVAL_UNITS = ["minute", "hour", "day", "week", "month"] as const;

export const SPECIFIC_TIME_SLOTS = [
  "morning",
  "noon",
  "afternoon",
  "evening",
  "bedtime",
  "night",
  "before_meal",
  "with_meal",
  "after_meal",
] as const;

export const DURATION_UNITS = [
  "day",
  "week",
  "month",
  "year",
  "until_finished",
  "ongoing",
] as const;

export const DOSAGE_ROUTES = [
  "oral",
  "sublingual",
  "buccal",
  "topical",
  "cutaneous",
  "nasal",
  "ophthalmic",
  "otic",
  "inhalation",
  "intravenous",
  "intramuscular",
  "subcutaneous",
  "rectal",
  "vaginal",
  "transdermal",
  "dental",
  "intra_articular",
  "nebulized",
] as const;

export interface StructuredDose {
  quantity: number;
  unit: string;
}

export type StructuredFrequency =
  | { type: "interval"; every: number; unit: string }
  | { type: "daily_count"; count: number }
  | {
    type: "weekly_pattern";
    days: Array<{ dayOfWeek: number; doses: number }>;
  }
  | { type: "specific_times"; times: string[] }
  | {
    type: "prn";
    maxPerDay?: number | null;
    minIntervalHours?: number | null;
    reason?: string | null;
  }
  | {
    type: "cyclic";
    activeDays: number;
    pauseDays: number;
    cycleCount?: number | null;
    activeSchedule?: { type: "daily_count"; count: number } | {
      type: "specific_times";
      times: string[];
    } | null;
  };

export interface StructuredDuration {
  quantity?: number | null;
  unit: string;
}

export interface StructuredDosage {
  schemaVersion: 1;
  dose?: StructuredDose | null;
  frequency?: StructuredFrequency | null;
  duration?: StructuredDuration | null;
  route?: string | null;
  freeTextInstructions?: string | null;
  pharmacistNotes?: string | null;
  patientFriendlyInstructions?: string | null;
  requiresManualReview?: boolean;
  reviewReasons?: string[];
}

export function formatDosageSummaryDisplay(item: {
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
  instructions?: string | null;
}): string {
  const parts: string[] = [];
  const s = item.structuredDosage;

  if (s?.dose) {
    parts.push(`${s.dose.quantity} ${s.dose.unit}`);
  } else if (item.doseAmount != null) {
    parts.push(
      `${item.doseAmount}${item.doseUnit ? ` ${item.doseUnit}` : ""}`,
    );
  }

  if (s?.frequency?.type === "daily_count") {
    parts.push(`${s.frequency.count}× / day`);
  } else if (s?.frequency?.type === "interval") {
    parts.push(`every ${s.frequency.every} ${s.frequency.unit}`);
  } else if (s?.frequency?.type === "specific_times") {
    parts.push(s.frequency.times.join(", "));
  } else if (s?.frequency?.type === "prn") {
    parts.push("PRN");
  } else if (item.frequencyPerDay != null && item.frequencyPerDay > 0) {
    parts.push(`${item.frequencyPerDay}× / day`);
  }

  if (s?.duration) {
    if (s.duration.unit === "until_finished") parts.push("until finished");
    else if (s.duration.unit === "ongoing") parts.push("ongoing");
    else if (s.duration.quantity != null) {
      parts.push(`${s.duration.quantity} ${s.duration.unit}(s)`);
    }
  } else if (item.durationDays != null && item.durationDays > 0) {
    parts.push(`${item.durationDays} day(s)`);
  }

  const route = s?.route ?? item.route;
  if (route) parts.push(route.replace(/_/g, " "));

  const text = s?.freeTextInstructions ?? s?.patientFriendlyInstructions ??
    item.instructions;
  if (text) parts.push(text);

  if (s?.requiresManualReview) parts.push("(manual review)");

  return parts.length > 0 ? parts.join(" · ") : "—";
}

export type StructuredDosageFormValues = {
  doseQuantity: string;
  doseUnit: string;
  frequencyType: string;
  dailyCount: string;
  intervalEvery: string;
  intervalUnit: string;
  durationQuantity: string;
  durationUnit: string;
  route: string;
  freeTextInstructions: string;
};

export const EMPTY_STRUCTURED_DOSAGE: StructuredDosageFormValues = {
  doseQuantity: "",
  doseUnit: "tablet",
  frequencyType: "",
  dailyCount: "1",
  intervalEvery: "8",
  intervalUnit: "hour",
  durationQuantity: "",
  durationUnit: "",
  route: "",
  freeTextInstructions: "",
};

/** Populate structured dosage form from API item (structured + legacy fallback). */
export function structuredDosageToFormValues(item: {
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
  instructions?: string | null;
}): StructuredDosageFormValues {
  const base: StructuredDosageFormValues = {
    doseQuantity: "",
    doseUnit: "tablet",
    frequencyType: "",
    dailyCount: "1",
    intervalEvery: "8",
    intervalUnit: "hour",
    durationQuantity: "",
    durationUnit: "",
    route: "",
    freeTextInstructions: "",
  };
  const s = item.structuredDosage;
  if (s) {
    const freq = s.frequency;
    return {
      doseQuantity: s.dose?.quantity != null ? String(s.dose.quantity) : "",
      doseUnit: s.dose?.unit ?? "tablet",
      frequencyType: freq?.type ?? "",
      dailyCount: freq?.type === "daily_count" ? String(freq.count) : "1",
      intervalEvery: freq?.type === "interval" ? String(freq.every) : "8",
      intervalUnit: freq?.type === "interval" ? String(freq.unit) : "hour",
      durationQuantity: s.duration?.quantity != null
        ? String(s.duration.quantity)
        : (item.durationDays != null ? String(item.durationDays) : ""),
      durationUnit: s.duration?.unit ??
        (item.durationDays != null ? "day" : ""),
      route: s.route ?? item.route ?? "",
      freeTextInstructions: s.freeTextInstructions ?? item.instructions ?? "",
    };
  }
  return {
    ...base,
    doseQuantity: item.doseAmount != null ? String(item.doseAmount) : "",
    doseUnit: item.doseUnit ?? "tablet",
    frequencyType:
      item.frequencyPerDay != null && item.frequencyPerDay > 0
        ? "daily_count"
        : "",
    dailyCount: item.frequencyPerDay != null ? String(item.frequencyPerDay) : "1",
    durationQuantity: item.durationDays != null ? String(item.durationDays) : "",
    durationUnit: item.durationDays != null ? "day" : "",
    route: item.route ?? "",
    freeTextInstructions: item.instructions ?? "",
  };
}

export function buildStructuredDosageDraft(input: {
  doseQuantity: string;
  doseUnit: string;
  frequencyType: string;
  dailyCount: string;
  intervalEvery: string;
  intervalUnit: string;
  durationQuantity: string;
  durationUnit: string;
  route: string;
  freeTextInstructions: string;
}): StructuredDosage | null {
  const doseQty = Number(input.doseQuantity);
  const hasDose = input.doseQuantity.trim() && Number.isFinite(doseQty) && doseQty > 0;

  let frequency: StructuredFrequency | null = null;
  if (input.frequencyType === "daily_count") {
    const count = Number(input.dailyCount);
    if (Number.isFinite(count) && count > 0) {
      frequency = { type: "daily_count", count };
    }
  } else if (input.frequencyType === "interval") {
    const every = Number(input.intervalEvery);
    if (Number.isFinite(every) && every > 0 && input.intervalUnit) {
      frequency = {
        type: "interval",
        every,
        unit: input.intervalUnit,
      };
    }
  }

  let duration: StructuredDuration | null = null;
  if (input.durationUnit) {
    if (input.durationUnit === "until_finished" || input.durationUnit === "ongoing") {
      duration = { unit: input.durationUnit };
    } else {
      const dq = Number(input.durationQuantity);
      if (Number.isFinite(dq) && dq > 0) {
        duration = { quantity: dq, unit: input.durationUnit };
      }
    }
  }

  if (!hasDose && !frequency && !duration && !input.route.trim() && !input.freeTextInstructions.trim()) {
    return null;
  }

  return {
    schemaVersion: 1,
    dose: hasDose ? { quantity: doseQty, unit: input.doseUnit || "tablet" } : null,
    frequency,
    duration,
    route: input.route.trim() || null,
    freeTextInstructions: input.freeTextInstructions.trim() || null,
  };
}
