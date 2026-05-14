/**
 * AdherenceSweepService — Phase B (PR 12, Choice 2.A).
 *
 * Periodic batch that finds plans more than
 * `CYCLE_LATE_GRACE_DAYS` past their expected refill date and asks
 * the engine to build a snapshot for each. The engine emits both
 * `adherence.snapshot_created` and `adherence.cycle_late` when the
 * overdue threshold is exceeded.
 *
 * Trigger choice (Choice 2.A)
 *   * Delivery events catch normal completion of a cycle.
 *   * This sweep catches patients who never completed a refill —
 *     no `delivery.completed` will ever fire for them, so without
 *     the sweep their adherence signal would silently freeze.
 *
 * Cron wiring is intentionally out of scope for this PR. The service
 * exposes a `runSweep()` entry point that ops can call from a Deno
 * cron job, a queue worker, or a one-off admin endpoint when we're
 * ready. The runtime registers no scheduler.
 */

import { adherenceEngine, AdherenceEngine, CYCLE_LATE_GRACE_DAYS } from "./adherenceEngine.ts";
import {
  type RecurringPlanRepository,
  recurringPlanRepository,
} from "../../prescriptions/repositories/index.ts";
import {
  daysBetweenIso,
  todayIsoUtc,
} from "./depletionCalculator.ts";

export interface SweepResult {
  scanned: number;
  built: number;
  cycleLateEmitted: number;
  severeRiskEmitted: number;
  skippedDuplicate: number;
  errors: Array<{ planId: string; message: string }>;
}

export interface RunSweepOptions {
  /** YYYY-MM-DD; defaults to today (UTC). */
  asOfDate?: string;
  /** Max plans per pass. Defaults to 500 (matches reminder sweep). */
  limit?: number;
  /** Only consider plans whose `next_eligible_refill_date` is at
   *  least this many days in the past. Defaults to
   *  `CYCLE_LATE_GRACE_DAYS` (14) so the sweep matches the spec's
   *  "refill delayed > 14 days" severe-risk threshold. */
  graceDays?: number;
}

export class AdherenceSweepService {
  constructor(
    private readonly planRepo: RecurringPlanRepository =
      recurringPlanRepository,
    private readonly engine: AdherenceEngine = adherenceEngine,
  ) {}

  async runSweep(options: RunSweepOptions = {}): Promise<SweepResult> {
    const asOf = options.asOfDate ?? todayIsoUtc();
    const grace = options.graceDays ?? CYCLE_LATE_GRACE_DAYS;
    const limit = options.limit ?? 500;

    // "Late" = next_eligible_refill_date <= (today - grace).
    // We reuse `listDueForReminder` with that shifted cutoff so we
    // avoid a new repository method just for the sweep.
    const cutoff = shiftIso(asOf, -grace);
    const plans = await this.planRepo.listDueForReminder(cutoff, { limit });

    const result: SweepResult = {
      scanned: plans.length,
      built: 0,
      cycleLateEmitted: 0,
      severeRiskEmitted: 0,
      skippedDuplicate: 0,
      errors: [],
    };

    for (const plan of plans) {
      try {
        const out = await this.engine.buildSnapshotForSweep({
          planId: plan.id,
          triggeredAt: asOf,
        });
        if (out == null) continue;
        if (!out.createdNew) {
          result.skippedDuplicate += 1;
          continue;
        }
        result.built += 1;
        if (out.cycleLateEmitted) result.cycleLateEmitted += 1;
        if (out.severeRiskEmitted) result.severeRiskEmitted += 1;
      } catch (err) {
        result.errors.push({
          planId: plan.id,
          message: err instanceof Error ? err.message : String(err),
        });
        console.warn(
          `[AdherenceSweep] plan=${plan.id} sweep failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    return result;
  }
}

export const adherenceSweepService = new AdherenceSweepService();

function shiftIso(iso: string, days: number): string {
  // Tiny helper to keep this file self-contained (avoids reaching
  // into the depletion calculator just for date arithmetic).
  const datePart = iso.length >= 10 ? iso.slice(0, 10) : iso;
  const [y, m, d] = datePart.split("-").map((s) => Number.parseInt(s, 10));
  const ms = Date.UTC(y, m - 1, d) + days * 86_400_000;
  const out = new Date(ms);
  const yyyy = out.getUTCFullYear();
  const mm = String(out.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(out.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Re-export so callers don't need a deep import.
export { daysBetweenIso };
