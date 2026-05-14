/**
 * depletionCalculator — Phase B (§2.1 of the adherence spec).
 *
 * Pure, DB-free expansion of the existing
 * `computeConsumption()` helper from
 * `prescriptions/services/consumptionEstimateService.ts`. The Phase
 * B layer adds:
 *
 *   - explicit `reminderBufferDays` injection so the dynamic buffer
 *     (resolved by `refillBufferResolver`) can flow through without
 *     mutating the constant baked into the original module;
 *   - `boxSize` surfaced as a transparency hint (informational only,
 *     never part of the formula);
 *   - PRN detection — when `isPrn === true` the function returns
 *     `null`s rather than a number, so the engine can stamp the
 *     snapshot as `'unscored'` per §3.3 ("PRN medications should not
 *     auto-trigger refill reminders by default").
 *
 * Math
 * ----
 *   units_per_day        = dose_amount * frequency_per_day
 *                          (dose_amount defaults to 1 — Choice 2.A,
 *                          unchanged from PR 9)
 *   units_on_hand        = prescribed_quantity
 *   days_remaining       = floor(units_on_hand / units_per_day)
 *   run_out_date         = dispensed_at + days_remaining days
 *   next_eligible_refill = run_out_date - reminder_buffer_days
 */

const DEFAULT_DOSE_AMOUNT = 1;

export interface DepletionInputs {
  prescribedQuantity: number;
  doseAmount: number | null;
  frequencyPerDay: number | null;
  /** Informational hint only; never folded into the formula. */
  boxSize?: number | null;
  /** PRN ("as-needed") flag — when true, depletion math is skipped.
   *  The engine treats the result as unscored. */
  isPrn?: boolean;
}

export interface DepletionResult {
  /** YYYY-MM-DD string; `null` when the inputs are unscored (PRN or
   *  missing). */
  estimatedEmptyDate: string | null;
  /** YYYY-MM-DD string; `null` when unscored. */
  nextEligibleRefillDate: string | null;
  /** `null` for unscored. */
  estimatedDaysSupply: number | null;
  /** `null` for unscored. */
  unitsPerDay: number | null;
  /** `null` for unscored. */
  unitsOnHand: number | null;
  /** Mirrors `inputs.boxSize`. Always echoed so the engine can dump
   *  it into `components_json` for transparency. */
  boxSize: number | null;
  /** Why the result is unscored, when it is. */
  unscoredReason:
    | null
    | "prn_medication"
    | "missing_consumption_inputs";
}

export function computeDepletion(
  inputs: DepletionInputs,
  dispensedAtIso: string,
  reminderBufferDays: number,
): DepletionResult {
  if (inputs.isPrn === true) {
    return {
      estimatedEmptyDate: null,
      nextEligibleRefillDate: null,
      estimatedDaysSupply: null,
      unitsPerDay: null,
      unitsOnHand: null,
      boxSize: inputs.boxSize ?? null,
      unscoredReason: "prn_medication",
    };
  }

  const qty = inputs.prescribedQuantity;
  const freq = inputs.frequencyPerDay ?? 0;
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(freq) || freq <= 0) {
    return {
      estimatedEmptyDate: null,
      nextEligibleRefillDate: null,
      estimatedDaysSupply: null,
      unitsPerDay: null,
      unitsOnHand: null,
      boxSize: inputs.boxSize ?? null,
      unscoredReason: "missing_consumption_inputs",
    };
  }

  const doseAmount = (inputs.doseAmount == null || inputs.doseAmount <= 0)
    ? DEFAULT_DOSE_AMOUNT
    : inputs.doseAmount;
  const unitsPerDay = doseAmount * freq;
  const daysSupply = Math.max(0, Math.floor(qty / unitsPerDay));

  return {
    estimatedEmptyDate: addDaysIso(dispensedAtIso, daysSupply),
    nextEligibleRefillDate: addDaysIso(
      dispensedAtIso,
      daysSupply - Math.max(0, reminderBufferDays),
    ),
    estimatedDaysSupply: daysSupply,
    unitsPerDay,
    unitsOnHand: qty,
    boxSize: inputs.boxSize ?? null,
    unscoredReason: null,
  };
}

/** Days between two YYYY-MM-DD dates, signed. Negative when `later`
 *  precedes `earlier`. Anchored at UTC midnight so DST never tilts
 *  the result. */
export function daysBetweenIso(earlier: string, later: string): number {
  const [y1, m1, d1] = earlier.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = later.slice(0, 10).split("-").map(Number);
  if ([y1, m1, d1, y2, m2, d2].some((n) => !Number.isFinite(n))) {
    throw new Error(
      `daysBetweenIso: invalid input(s) earlier=${earlier} later=${later}`,
    );
  }
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86_400_000);
}

/** Adds `days` (may be negative) to a YYYY-MM-DD or ISO-8601 input,
 *  returning a YYYY-MM-DD string. Anchored at UTC midnight. */
export function addDaysIso(input: string, days: number): string {
  const datePart = input.length >= 10 ? input.slice(0, 10) : input;
  const [y, m, d] = datePart.split("-").map((s) => Number.parseInt(s, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    throw new Error(`addDaysIso: invalid input ${input}`);
  }
  const ms = Date.UTC(y, m - 1, d) + days * 86_400_000;
  const out = new Date(ms);
  const yyyy = out.getUTCFullYear();
  const mm = String(out.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(out.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** ISO YYYY-MM-DD for today's date in UTC. */
export function todayIsoUtc(now: Date = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
