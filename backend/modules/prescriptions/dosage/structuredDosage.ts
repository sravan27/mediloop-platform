/**
 * Structured dosage / posology — schema v1 (additive, backward-compatible).
 *
 * Legacy columns on prescription_items (dose_amount, frequency_per_day, …)
 * are derived when safe; complex schedules set requiresManualReview instead
 * of blocking prescription creation.
 */

export const STRUCTURED_DOSAGE_SCHEMA_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Known enum values (extensible — unknown strings are accepted with warnings)
// ---------------------------------------------------------------------------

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

export const INTERVAL_UNITS = [
  "minute",
  "hour",
  "day",
  "week",
  "month",
] as const;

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

export type KnownDoseUnit = (typeof DOSE_UNITS)[number];
export type KnownFrequencyType = (typeof FREQUENCY_TYPES)[number];
export type KnownIntervalUnit = (typeof INTERVAL_UNITS)[number];
export type KnownSpecificTimeSlot = (typeof SPECIFIC_TIME_SLOTS)[number];
export type KnownDurationUnit = (typeof DURATION_UNITS)[number];
export type KnownDosageRoute = (typeof DOSAGE_ROUTES)[number];

/** Extensible string enums — known values are preferred; others warn, not reject. */
export type DoseUnit = KnownDoseUnit | (string & {});
export type DosageRoute = KnownDosageRoute | (string & {});

export interface StructuredDose {
  quantity: number;
  unit: DoseUnit;
}

export interface IntervalFrequency {
  type: "interval";
  every: number;
  unit: KnownIntervalUnit | (string & {});
}

export interface DailyCountFrequency {
  type: "daily_count";
  count: number;
}

export interface WeeklyPatternDay {
  dayOfWeek: number; // 0 = Sunday … 6 = Saturday
  doses: number;
}

export interface WeeklyPatternFrequency {
  type: "weekly_pattern";
  days: WeeklyPatternDay[];
}

export interface SpecificTimesFrequency {
  type: "specific_times";
  times: Array<KnownSpecificTimeSlot | (string & {})>;
}

export interface PrnFrequency {
  type: "prn";
  maxPerDay?: number | null;
  minIntervalHours?: number | null;
  reason?: string | null;
}

export interface CyclicFrequency {
  type: "cyclic";
  activeDays: number;
  pauseDays: number;
  cycleCount?: number | null;
  /** Optional inner schedule during active days */
  activeSchedule?: DailyCountFrequency | SpecificTimesFrequency | null;
}

export type StructuredFrequency =
  | IntervalFrequency
  | DailyCountFrequency
  | WeeklyPatternFrequency
  | SpecificTimesFrequency
  | PrnFrequency
  | CyclicFrequency;

export interface StructuredDuration {
  quantity?: number | null;
  unit: KnownDurationUnit | (string & {});
}

export interface StructuredDosage {
  schemaVersion: typeof STRUCTURED_DOSAGE_SCHEMA_VERSION;
  dose?: StructuredDose | null;
  frequency?: StructuredFrequency | null;
  duration?: StructuredDuration | null;
  route?: DosageRoute | null;
  freeTextInstructions?: string | null;
  pharmacistNotes?: string | null;
  patientFriendlyInstructions?: string | null;
  requiresManualReview?: boolean;
  reviewReasons?: string[];
}

export interface LegacyDosageFields {
  doseAmount: number | null;
  doseUnit: string | null;
  frequencyPerDay: number | null;
  durationDays: number | null;
  route: string | null;
  instructions: string | null;
}

export interface ParseStructuredDosageResult {
  value: StructuredDosage | null;
  warnings: string[];
  requiresManualReview: boolean;
}

export interface ConsumptionInputs {
  doseAmount: number | null;
  frequencyPerDay: number | null;
  canEstimate: boolean;
  requiresManualReview: boolean;
}

export interface RefillQuantityEstimate {
  estimatedUnits: number | null;
  canEstimate: boolean;
  requiresManualReview: boolean;
  reason?: string;
}

const KNOWN_DOSE_UNITS = new Set<string>(DOSE_UNITS);
const KNOWN_ROUTES = new Set<string>(DOSAGE_ROUTES);
const KNOWN_FREQ_TYPES = new Set<string>(FREQUENCY_TYPES);
const KNOWN_INTERVAL_UNITS = new Set<string>(INTERVAL_UNITS);
const KNOWN_DURATION_UNITS = new Set<string>(DURATION_UNITS);
const KNOWN_TIME_SLOTS = new Set<string>(SPECIFIC_TIME_SLOTS);

function isObject(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function positiveNumber(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNegativeInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && Number.isInteger(n) ? n : null;
}

function optionalString(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function warnUnknown(
  warnings: string[],
  label: string,
  value: string,
  known: Set<string>,
): void {
  if (!known.has(value)) {
    warnings.push(`Unknown ${label}: ${value}`);
  }
}

function parseDose(raw: unknown, warnings: string[]): StructuredDose | null {
  if (!isObject(raw)) return null;
  const quantity = positiveNumber(raw.quantity);
  const unit = optionalString(raw.unit);
  if (quantity == null || !unit) return null;
  warnUnknown(warnings, "dose unit", unit, KNOWN_DOSE_UNITS);
  return { quantity, unit };
}

function parseFrequency(
  raw: unknown,
  warnings: string[],
  reviewReasons: string[],
): StructuredFrequency | null {
  if (!isObject(raw)) return null;
  const type = optionalString(raw.type);
  if (!type || !KNOWN_FREQ_TYPES.has(type)) {
    warnings.push("Invalid or missing frequency.type");
    return null;
  }

  switch (type) {
    case "interval": {
      const every = positiveNumber(raw.every);
      const unit = optionalString(raw.unit);
      if (every == null || !unit) return null;
      warnUnknown(warnings, "interval unit", unit, KNOWN_INTERVAL_UNITS);
      return { type: "interval", every, unit: unit as KnownIntervalUnit };
    }
    case "daily_count": {
      const count = positiveNumber(raw.count);
      if (count == null) return null;
      return { type: "daily_count", count };
    }
    case "weekly_pattern": {
      if (!Array.isArray(raw.days) || raw.days.length === 0) return null;
      const days: WeeklyPatternDay[] = [];
      for (const d of raw.days) {
        if (!isObject(d)) continue;
        const dayOfWeek = nonNegativeInt(d.dayOfWeek);
        const doses = positiveNumber(d.doses);
        if (dayOfWeek == null || doses == null || dayOfWeek > 6) continue;
        days.push({ dayOfWeek, doses });
      }
      if (days.length === 0) return null;
      reviewReasons.push("weekly_pattern_schedule");
      return { type: "weekly_pattern", days };
    }
    case "specific_times": {
      if (!Array.isArray(raw.times) || raw.times.length === 0) return null;
      const times: string[] = [];
      for (const t of raw.times) {
        const slot = optionalString(t);
        if (!slot) continue;
        warnUnknown(warnings, "time slot", slot, KNOWN_TIME_SLOTS);
        times.push(slot);
      }
      if (times.length === 0) return null;
      return { type: "specific_times", times };
    }
    case "prn": {
      const maxPerDay = raw.maxPerDay == null ? null : positiveNumber(raw.maxPerDay);
      const minIntervalHours = raw.minIntervalHours == null
        ? null
        : positiveNumber(raw.minIntervalHours);
      return {
        type: "prn",
        maxPerDay,
        minIntervalHours,
        reason: optionalString(raw.reason),
      };
    }
    case "cyclic": {
      const activeDays = positiveNumber(raw.activeDays);
      const pauseDays = nonNegativeInt(raw.pauseDays);
      if (activeDays == null || pauseDays == null) return null;
      reviewReasons.push("cyclic_schedule");
      let activeSchedule: DailyCountFrequency | SpecificTimesFrequency | null = null;
      if (isObject(raw.activeSchedule)) {
        const inner = parseFrequency(raw.activeSchedule, warnings, reviewReasons);
        if (inner?.type === "daily_count" || inner?.type === "specific_times") {
          activeSchedule = inner;
        }
      }
      return {
        type: "cyclic",
        activeDays,
        pauseDays,
        cycleCount: raw.cycleCount == null ? null : positiveNumber(raw.cycleCount),
        activeSchedule,
      };
    }
    default:
      return null;
  }
}

function parseDuration(
  raw: unknown,
  warnings: string[],
): StructuredDuration | null {
  if (!isObject(raw)) return null;
  const unit = optionalString(raw.unit);
  if (!unit) return null;
  warnUnknown(warnings, "duration unit", unit, KNOWN_DURATION_UNITS);
  const quantity = raw.quantity == null ? null : positiveNumber(raw.quantity);
  if (unit !== "until_finished" && unit !== "ongoing" && quantity == null) {
    return null;
  }
  return { quantity, unit: unit as KnownDurationUnit };
}

/** Lenient parse — never throws; marks complex schedules for manual review. */
export function parseStructuredDosage(raw: unknown): ParseStructuredDosageResult {
  if (raw == null) {
    return { value: null, warnings: [], requiresManualReview: false };
  }
  if (!isObject(raw)) {
    return {
      value: null,
      warnings: ["structuredDosage must be an object"],
      requiresManualReview: true,
    };
  }

  const warnings: string[] = [];
  const reviewReasons: string[] = [];

  const dose = parseDose(raw.dose, warnings);
  const frequency = parseFrequency(raw.frequency, warnings, reviewReasons);
  const duration = parseDuration(raw.duration, warnings);
  const routeRaw = optionalString(raw.route);
  if (routeRaw) warnUnknown(warnings, "route", routeRaw, KNOWN_ROUTES);

  const hasContent = Boolean(
    dose || frequency || duration || routeRaw ||
      optionalString(raw.freeTextInstructions) ||
      optionalString(raw.pharmacistNotes) ||
      optionalString(raw.patientFriendlyInstructions),
  );

  if (!hasContent) {
    return { value: null, warnings, requiresManualReview: false };
  }

  if (Boolean(raw.requiresManualReview)) {
    reviewReasons.push("flagged_manual_review");
  }

  const value: StructuredDosage = {
    schemaVersion: STRUCTURED_DOSAGE_SCHEMA_VERSION,
    dose: dose ?? null,
    frequency: frequency ?? null,
    duration: duration ?? null,
    route: routeRaw,
    freeTextInstructions: optionalString(raw.freeTextInstructions),
    pharmacistNotes: optionalString(raw.pharmacistNotes),
    patientFriendlyInstructions: optionalString(raw.patientFriendlyInstructions),
    requiresManualReview: reviewReasons.length > 0,
    reviewReasons: reviewReasons.length > 0 ? [...new Set(reviewReasons)] : undefined,
  };

  return {
    value,
    warnings,
    requiresManualReview: value.requiresManualReview === true,
  };
}

function intervalToDays(unit: string, every: number): number | null {
  switch (unit) {
    case "minute":
      return every / (60 * 24);
    case "hour":
      return every / 24;
    case "day":
      return every;
    case "week":
      return every * 7;
    case "month":
      return every * 30;
    default:
      return null;
  }
}

/** Derive legacy frequency_per_day when the schedule is computable. */
export function deriveFrequencyPerDay(
  frequency: StructuredFrequency | null | undefined,
): number | null {
  if (!frequency) return null;

  switch (frequency.type) {
    case "daily_count":
      return frequency.count;
    case "interval": {
      const days = intervalToDays(frequency.unit, frequency.every);
      if (days == null || days <= 0) return null;
      return 1 / days;
    }
    case "specific_times":
      return frequency.times.length;
    case "prn":
      return frequency.maxPerDay ?? null;
    case "weekly_pattern": {
      const perWeek = frequency.days.reduce((s, d) => s + d.doses, 0);
      return perWeek > 0 ? perWeek / 7 : null;
    }
    case "cyclic": {
      if (!frequency.activeSchedule) return null;
      const inner = deriveFrequencyPerDay(frequency.activeSchedule);
      if (inner == null) return null;
      const cycleLen = frequency.activeDays + frequency.pauseDays;
      if (cycleLen <= 0) return null;
      return (inner * frequency.activeDays) / cycleLen;
    }
    default:
      return null;
  }
}

/** Approximate duration in calendar days. */
export function deriveDurationDays(
  duration: StructuredDuration | null | undefined,
): number | null {
  if (!duration) return null;
  const q = duration.quantity ?? null;
  switch (duration.unit) {
    case "day":
      return q;
    case "week":
      return q == null ? null : Math.round(q * 7);
    case "month":
      return q == null ? null : Math.round(q * 30);
    case "year":
      return q == null ? null : Math.round(q * 365);
    case "until_finished":
    case "ongoing":
      return null;
    default:
      return q;
  }
}

export function deriveLegacyFields(
  structured: StructuredDosage | null | undefined,
  existing: Partial<LegacyDosageFields> = {},
): LegacyDosageFields {
  const out: LegacyDosageFields = {
    doseAmount: existing.doseAmount ?? null,
    doseUnit: existing.doseUnit ?? null,
    frequencyPerDay: existing.frequencyPerDay ?? null,
    durationDays: existing.durationDays ?? null,
    route: existing.route ?? null,
    instructions: existing.instructions ?? null,
  };

  if (!structured) return out;

  if (structured.dose?.quantity != null) {
    out.doseAmount = structured.dose.quantity;
    out.doseUnit = structured.dose.unit;
  }
  const freq = deriveFrequencyPerDay(structured.frequency);
  if (freq != null && (out.frequencyPerDay == null || out.frequencyPerDay <= 0)) {
    out.frequencyPerDay = Math.round(freq * 10000) / 10000;
  }
  const dur = deriveDurationDays(structured.duration);
  if (dur != null && out.durationDays == null) {
    out.durationDays = dur;
  }
  if (structured.route && !out.route) {
    out.route = structured.route;
  }
  const textParts: string[] = [];
  if (structured.freeTextInstructions) {
    textParts.push(structured.freeTextInstructions);
  }
  if (structured.patientFriendlyInstructions) {
    textParts.push(structured.patientFriendlyInstructions);
  }
  if (textParts.length > 0 && !out.instructions) {
    out.instructions = textParts.join(" · ");
  }

  return out;
}

export function mergeItemDosageFields(input: {
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  doseUnit?: string | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  route?: string | null;
  instructions?: string | null;
}): {
  structuredDosage: StructuredDosage | null;
  legacy: LegacyDosageFields;
} {
  const structured = input.structuredDosage ?? null;
  const derived = deriveLegacyFields(structured, {
    doseAmount: input.doseAmount ?? null,
    doseUnit: input.doseUnit ?? null,
    frequencyPerDay: input.frequencyPerDay ?? null,
    durationDays: input.durationDays ?? null,
    route: input.route ?? null,
    instructions: input.instructions ?? null,
  });

  return { structuredDosage: structured, legacy: derived };
}

export function extractConsumptionInputs(item: {
  structuredDosage?: StructuredDosage | null;
  doseAmount?: number | null;
  frequencyPerDay?: number | null;
}): ConsumptionInputs {
  const merged = mergeItemDosageFields({
    structuredDosage: item.structuredDosage,
    doseAmount: item.doseAmount,
    frequencyPerDay: item.frequencyPerDay,
  });
  const requiresManualReview = item.structuredDosage?.requiresManualReview === true;
  const freq = merged.legacy.frequencyPerDay;
  const canEstimate = !requiresManualReview &&
    freq != null &&
    freq > 0;

  return {
    doseAmount: merged.legacy.doseAmount,
    frequencyPerDay: freq,
    canEstimate,
    requiresManualReview,
  };
}

/** Human-readable one-liner for pharmacy / detail views. */
export function formatDosageSummary(item: {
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

  if (s?.frequency) {
    parts.push(formatFrequencyPhrase(s.frequency));
  } else if (item.frequencyPerDay != null && item.frequencyPerDay > 0) {
    parts.push(`${item.frequencyPerDay}× / day`);
  }

  if (s?.duration) {
    parts.push(formatDurationPhrase(s.duration));
  } else if (item.durationDays != null && item.durationDays > 0) {
    parts.push(`${item.durationDays} day(s)`);
  }

  const route = s?.route ?? item.route;
  if (route) parts.push(route.replace(/_/g, " "));

  const text = s?.freeTextInstructions ?? s?.patientFriendlyInstructions ??
    item.instructions;
  if (text) parts.push(text);

  if (s?.requiresManualReview) {
    parts.push("(manual review)");
  }

  return parts.length > 0 ? parts.join(" · ") : "—";
}

function formatFrequencyPhrase(f: StructuredFrequency): string {
  switch (f.type) {
    case "daily_count":
      return `${f.count}× / day`;
    case "interval":
      return `every ${f.every} ${f.unit}`;
    case "specific_times":
      return f.times.join(", ");
    case "prn": {
      const bits = ["PRN"];
      if (f.maxPerDay) bits.push(`max ${f.maxPerDay}/day`);
      if (f.minIntervalHours) bits.push(`≥${f.minIntervalHours}h apart`);
      if (f.reason) bits.push(f.reason);
      return bits.join(" ");
    }
    case "weekly_pattern":
      return `weekly (${f.days.length} day pattern)`;
    case "cyclic":
      return `cyclic ${f.activeDays}d on / ${f.pauseDays}d off`;
    default:
      return "custom schedule";
  }
}

function formatDurationPhrase(d: StructuredDuration): string {
  if (d.unit === "until_finished") return "until finished";
  if (d.unit === "ongoing") return "ongoing";
  if (d.quantity != null) return `${d.quantity} ${d.unit}(s)`;
  return d.unit;
}

/**
 * Estimate units needed for one treatment period (safe / conservative).
 * Returns null when schedule is too complex for automatic math.
 */
export function estimateRefillQuantity(input: {
  structuredDosage?: StructuredDosage | null;
  prescribedQuantity: number;
  doseAmount?: number | null;
  frequencyPerDay?: number | null;
  durationDays?: number | null;
  cycleDays?: number | null;
}): RefillQuantityEstimate {
  const consumption = extractConsumptionInputs(input);
  if (!consumption.canEstimate) {
    return {
      estimatedUnits: null,
      canEstimate: false,
      requiresManualReview: consumption.requiresManualReview,
      reason: consumption.requiresManualReview
        ? "complex_or_flagged_schedule"
        : "missing_frequency",
    };
  }

  const merged = mergeItemDosageFields({
    structuredDosage: input.structuredDosage,
    doseAmount: input.doseAmount,
    frequencyPerDay: input.frequencyPerDay,
    durationDays: input.durationDays,
  });

  const doseAmount = (merged.legacy.doseAmount == null || merged.legacy.doseAmount <= 0)
    ? 1
    : merged.legacy.doseAmount;
  const unitsPerDay = doseAmount * (merged.legacy.frequencyPerDay ?? 0);

  let periodDays = merged.legacy.durationDays;
  if (periodDays == null && input.cycleDays != null && input.cycleDays > 0) {
    periodDays = input.cycleDays;
  }

  if (periodDays == null || periodDays <= 0) {
    return {
      estimatedUnits: input.prescribedQuantity,
      canEstimate: true,
      requiresManualReview: false,
      reason: "used_prescribed_quantity",
    };
  }

  const estimated = Math.ceil(unitsPerDay * periodDays);
  return {
    estimatedUnits: Math.min(estimated, input.prescribedQuantity),
    canEstimate: true,
    requiresManualReview: false,
  };
}

export function serializeStructuredDosage(
  value: StructuredDosage | null,
): Record<string, unknown> | null {
  if (!value) return null;
  return value as unknown as Record<string, unknown>;
}

export function deserializeStructuredDosage(
  row: unknown,
): StructuredDosage | null {
  if (row == null) return null;
  const parsed = parseStructuredDosage(row);
  return parsed.value;
}
