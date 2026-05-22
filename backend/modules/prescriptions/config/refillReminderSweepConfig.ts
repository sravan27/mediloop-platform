/**
 * Refill scheduling reminder sweep — feature flags (env-driven).
 *
 * Default: disabled. When enabled, emits `refill.reminder_due` outbox events
 * without creating refill requests or routing to pharmacy.
 */

/** Master switch — must be exactly `"true"` to run sweep/cron. */
export function isRefillReminderSweepEnabled(): boolean {
  return Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED") === "true";
}

/** When true, plans with scheduling `manual_review` may still receive reminders. */
export function includeManualReviewPlansInSweep(): boolean {
  return Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW") ===
    "true";
}

/** Minimum days between reminders for the same plan (dedupe). */
export function refillReminderSweepCooldownDays(): number {
  const raw = Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_COOLDOWN_DAYS");
  const n = raw ? Number.parseInt(raw, 10) : 7;
  return Number.isFinite(n) && n > 0 ? n : 7;
}

/** Max active plans scanned per sweep tick. */
export function refillReminderSweepBatchLimit(): number {
  const raw = Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_LIMIT");
  const n = raw ? Number.parseInt(raw, 10) : 500;
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2000) : 500;
}
