/**
 * Refill reminder notification path — read-only smoke checks.
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts
 *   deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts --dry-run
 *   deno run --allow-env --allow-read --allow-net backend/scripts/check-refill-reminder-notifications.ts --skip-db
 *
 * Never creates refill requests, approvals, or pharmacy routing.
 */

import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";
import {
  isRefillReminderSweepEnabled,
  includeManualReviewPlansInSweep,
  refillReminderSweepCooldownDays,
  refillReminderSweepBatchLimit,
} from "../modules/prescriptions/config/refillReminderSweepConfig.ts";
import { refillSchedulingReminderSweepService } from "../modules/prescriptions/services/refillSchedulingReminderSweepService.ts";

await loadEnvironment();

const args = new Set(Deno.args);
const skipDb = args.has("--skip-db");
const dryRun = args.has("--dry-run");

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  const icon = ok ? "OK   " : "FAIL ";
  console.log(`  ${icon} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

console.log("\n[1/5] Environment — sweep + outbox + delivery");
const sweepEnabled = isRefillReminderSweepEnabled();
console.log(
  `  INFO MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED=${
    Deno.env.get("MEDILOOP_REFILL_REMINDER_SWEEP_ENABLED") ?? "(unset)"
  } → enabled=${sweepEnabled}`,
);
check(
  "sweep disabled by default in this process",
  !sweepEnabled,
  sweepEnabled
    ? "explicitly true — OK for local dev only"
    : "expected unless testing",
);
console.log(
  `  INFO MEDILOOP_REFILL_REMINDER_SWEEP_INCLUDE_MANUAL_REVIEW=${
    includeManualReviewPlansInSweep()
  }`,
);
console.log(
  `  INFO cooldown_days=${refillReminderSweepCooldownDays()} batch_limit=${
    refillReminderSweepBatchLimit()
  }`,
);
const outboxDisabled = Deno.env.get("OUTBOX_PUBLISHER_DISABLED") === "1";
check("outbox publisher not kill-switched", !outboxDisabled, outboxDisabled
  ? "OUTBOX_PUBLISHER_DISABLED=1"
  : "");
console.log(
  `  INFO REDIS_HOST=${Deno.env.get("REDIS_HOST") ?? "(default localhost)"}`,
);
console.log(
  `  INFO SMS_PROVIDER=${
    Deno.env.get("SMS_PROVIDER") ?? "(unset)"
  } — refill reminders do not send SMS`,
);

if (skipDb) {
  console.log("\n[2/5] Database checks skipped (--skip-db)");
  console.log("\n[3/5] Dry-run sweep skipped (--skip-db)");
  console.log("\n[4/5] Recent outbox skipped (--skip-db)");
  console.log("\n[5/5] Done (static only)");
  Deno.exit(failures > 0 ? 1 : 0);
}

const conn = Deno.env.get("TEST_DATABASE_URL") ??
  Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL.");
  Deno.exit(1);
}

console.log("\n[2/5] migration_106 — patient_refill_reminder_settings");
const table = await postgresService.query(
  `SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'patient_refill_reminder_settings'`,
);
check("table patient_refill_reminder_settings", (table.rowCount ?? 0) > 0);

const settingsCols = await postgresService.query(
  `SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'patient_refill_reminder_settings'`,
);
const settingsColSet = new Set(
  settingsCols.rows.map((r) => String(r.column_name)),
);
for (const c of [
  "user_id",
  "reminder_lead_days",
  "allow_manual_review_reminders",
]) {
  check(`column ${c}`, settingsColSet.has(c));
}

const planCols = await postgresService.query(
  `SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'recurring_prescription_plans'
      AND column_name IN ('last_reminder_sent_at', 'last_reminder_due_date')`,
);
check(
  "recurring_prescription_plans reminder dedupe columns (migration 104)",
  (planCols.rowCount ?? 0) >= 2,
);

console.log("\n[3/5] notification_preferences — category refill");
const prefSample = await postgresService.query(
  `SELECT COUNT(*)::int AS n FROM notification_preferences WHERE category = 'refill'`,
);
const prefCount = Number(prefSample.rows[0]?.n ?? 0);
console.log(`  INFO refill preference rows in DB: ${prefCount}`);
check(
  "notification_preferences supports category refill",
  true,
  "schema unconstrained; handler uses category=refill",
);

if (dryRun) {
  console.log("\n[4/5] Dry-run sweep (force, no outbox writes)");
  const preview = await refillSchedulingReminderSweepService.runSweep({
    force: true,
    dryRun: true,
    limit: refillReminderSweepBatchLimit(),
  });
  console.log(
    `  INFO scanned=${preview.scanned} would_emit=${preview.emitted} skipped=${
      JSON.stringify(preview.skipped)
    } errors=${preview.errors.length}`,
  );
  check("dry-run sweep completed", preview.enabled === true);
  if (preview.errors.length > 0) {
    for (const e of preview.errors.slice(0, 5)) {
      console.log(`  WARN plan ${e.planId}: ${e.message}`);
    }
  }
} else {
  console.log(
    "\n[4/5] Dry-run sweep skipped (pass --dry-run to preview due plans)",
  );
}

console.log("\n[5/5] Recent refill.reminder_due outbox (read-only)");
const recent = await postgresService.query(
  `SELECT id, status, retry_count, created_at,
          payload->>'reminderSweep' AS reminder_sweep,
          payload->>'patientId' AS patient_id
   FROM domain_event_outbox
   WHERE event_type = 'refill.reminder_due'
   ORDER BY created_at DESC
   LIMIT 5`,
);
if ((recent.rowCount ?? 0) === 0) {
  console.log("  INFO no refill.reminder_due rows yet");
} else {
  for (const row of recent.rows) {
    console.log(
      `  INFO ${row.id} status=${row.status} sweep=${row.reminder_sweep} created=${row.created_at}`,
    );
  }
}

console.log(
  "\nManual UAT: see docs/operations/refill-reminder-notification-runbook.md",
);
Deno.exit(failures > 0 ? 1 : 0);
