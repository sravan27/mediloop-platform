/**
 * Applies Option C clinical-related SQL migrations in order for Postgres (e.g. Neon).
 * Uses `psql` (install PostgreSQL client, or run the same files in Neon SQL Editor).
 *
 * Loads the same env files as the API (`loadEnvironment`): repo-root `.env.test` (fills
 * unset keys, e.g. TEST_DATABASE_URL) then `backend/.env.development` when NODE_ENV is development.
 *
 * Override: `TEST_DATABASE_URL=... deno task apply-clinical-option-c-migrations`
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";

await loadEnvironment();

/** Phase 3 clinical CI + runbook 018→023 only (see docs/runbooks/neon-clinical-option-c-migrations.md). */
export const PHASE3_CLINICAL_MIGRATIONS = [
  "migration_018_prescriptions_teleconsultations.sql",
  "migration_019_option_c_phase1_schema.sql",
  "migration_020_option_c_phase3_clinical_attribution.sql",
  "migration_021_teleconsultation_status_confirmed.sql",
  "migration_022_platform_stats_marketplace.sql",
  "migration_023_option_c_phase4_attribution_status.sql",
] as const;

const MIGRATIONS = [
  ...PHASE3_CLINICAL_MIGRATIONS,
  "migration_024_bank_holidays.sql",
  "migration_025_auth_users_status.sql",
  "migration_030_doctor_availability.sql",
  "migration_031_plan_marketing_items.sql",
  "migration_032_role_dashboard_access.sql",
  "migration_033_patient_addresses.sql",
  "migration_034_practice_invites.sql",
  "migration_035_patient_primary_gp.sql",
  "migration_036_tenant_practice_visit_location.sql",
  "migration_037_teleconsultation_video_session.sql",
  "migration_038_teleconsultation_reschedule_requests.sql",
  "migration_039_teleconsultation_chat_messages.sql",
  "migration_040_auth_users_r2_professional_assets.sql",
  "migration_041_auth_users_r2_avatar.sql",
  "migration_042_referral_letters_medical_imaging.sql",
  "migration_043_referral_letter_recipient.sql",
  "migration_044_doctor_logo_rename.sql",
  "migration_045_doctor_metadata_doctor_id.sql",
  "migration_046_clinical_direct_messages.sql",
  "migration_047_owner_roles_dashboard_access.sql",
  "migration_048_auth_users_password_hash_guard.sql",
  "migration_049_tenant_type_backfill.sql",
  "migration_050_doctor_availability_tenant_id.sql",
  "migration_051_auth_users_profile_slice_7b.sql",
  "migration_052_role_change_guard_trigger.sql",
  "migration_053_fhir_resource_links.sql",
  "migration_054_patient_data_consents.sql",
  "migration_055_clinical_audit_logs.sql",
  // Prescription workflow — Phase 1 (foundation)
  "migration_056_clinical_audit_logs_prescription_columns.sql",
  "migration_057_domain_event_outbox.sql",
  "migration_058_medication_catalog.sql",
  // Prescription workflow — Phase 1 (prescription core)
  "migration_059_prescriptions.sql",
  "migration_060_prescription_items.sql",
  "migration_061_prescription_item_fulfilment_status.sql",
  // Prescription workflow — Phase 1 (pharmacy / order / stock)
  "migration_062_pharmacy_stock_items.sql",
  "migration_063_stock_movements.sql",
  "migration_064_pharmacy_prescription_inbox.sql",
  "migration_065_pharmacy_orders.sql",
  "migration_066_pharmacy_order_items.sql",
  "migration_067_supplier_orders.sql",
  "migration_068_reorder_proposals.sql",
  // Prescription workflow — Phase 1 (packaging / delivery)
  "migration_069_packages.sql",
  "migration_070_deliveries.sql",
  "migration_071_clinical_audit_logs_workflow_fks.sql",
  // Prescription workflow — Phase 1 (recurring / refill + payment scaffold)
  "migration_072_recurring_prescription_plans.sql",
  "migration_073_refill_requests.sql",
  "migration_074_medication_consumption_estimates.sql",
  "migration_075_payment_provider_records.sql",
  // Prescription workflow — Phase 2 (clinical validation + signing)
  "migration_076_prescription_signed_snapshots.sql",
  // Prescription workflow — Phase 2 (pharmacy inbox + patient routing)
  "migration_077_pharmacy_inbox_routing.sql",
  // Prescription workflow — Phase 2 (pharmacy preparation start)
  "migration_078_pharmacy_preparation_columns.sql",
  // Prescription workflow — Phase 2 (basket / order assembly)
  "migration_079_pharmacy_order_basket.sql",
  // Prescription workflow — Phase 2 (lock order for payment + first session)
  "migration_080_pharmacy_order_payment_lock.sql",
  // Prescription workflow — Phase 2 (Stripe webhook ledger + paid lifecycle)
  "migration_081_stripe_webhook_events.sql",
  // Prescription workflow — Phase 2 (delivery providers + API keys)
  "migration_082_delivery_providers.sql",
  // Prescription workflow — Phase 2 (recurring refill → inbox link, PR 9)
  "migration_083_pharmacy_inbox_refill_request_link.sql",
  "migration_084_medication_refill_policy.sql",
  "migration_085_adherence_snapshots.sql",
  "migration_086_dose_confirmations.sql",
  "migration_087_stock_low_stock_alerts.sql",
  // Supplier portal — Track A P0 (tenant + pharmacy relationship foundation)
  "migration_088_supplier_tenant_foundation.sql",
  "migration_089_supplier_orders_supplier_fk.sql",
  "migration_090_supplier_order_fulfilment.sql",
  "migration_091_b2b_supplier_products.sql",
  "migration_092_b2b_catalog_order_linkage.sql",
  "migration_093_partner_applications.sql",
  "migration_097_medication_intelligence_foundation.sql",
] as const;

const scriptDir = dirname(fromFileUrl(import.meta.url));
const migrationsDir = join(scriptDir, "..", "migrations");

const conn =
  Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";

if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL.");
  Deno.exit(1);
}

async function runPsql(filePath: string): Promise<void> {
  const status = await new Deno.Command("psql", {
    args: ["--dbname=" + conn, "-v", "ON_ERROR_STOP=1", "-f", filePath],
    stdout: "inherit",
    stderr: "inherit",
  }).output();

  if (!status.success) {
    console.error(`psql failed for ${filePath} (exit ${status.code})`);
    Deno.exit(status.code ?? 1);
  }
}

/** Returns trimmed psql scalar output, or empty string on failure. */
async function psqlScalar(sql: string): Promise<string> {
  const output = await new Deno.Command("psql", {
    args: ["--dbname=" + conn, "-t", "-A", "-c", sql],
    stdout: "piped",
    stderr: "piped",
  }).output();
  if (!output.success) {
    const err = new TextDecoder().decode(output.stderr).trim();
    if (err && Deno.env.get("CI_PHASE3_ONLY") === "1") {
      console.warn(`psqlScalar failed: ${err.slice(0, 500)}`);
    }
    return "";
  }
  return new TextDecoder().decode(output.stdout).trim();
}

/** PostgreSQL boolean-as-text is `t`/`f` in psql display but `true`/`false` via ::text. */
function isTruthyPgBool(value: string): boolean {
  const v = value.trim().toLowerCase();
  return v === "t" || v === "true" || v === "1";
}

function markPhase3CiSkipped(reason: string): never {
  console.log(`Skipping Phase 3 CI migrations: ${reason}`);
  const ghEnv = Deno.env.get("GITHUB_ENV");
  if (ghEnv) {
    Deno.writeTextFileSync(ghEnv, "PHASE3_CI_SKIPPED=1\n", { append: true });
  }
  Deno.exit(0);
}

/** Neon CI branches hit a 512 MB project limit; probe with a tiny temp table. */
async function isNeonDiskFull(): Promise<boolean> {
  const output = await new Deno.Command("psql", {
    args: [
      "--dbname=" + conn,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      "CREATE TEMP TABLE _mediloop_ci_disk_probe (x int) ON COMMIT DROP;",
    ],
    stdout: "piped",
    stderr: "piped",
  }).output();
  if (output.success) return false;
  const err = new TextDecoder().decode(output.stderr);
  return (
    err.includes("512 MB") ||
    err.includes("size limit") ||
    err.includes("could not extend file")
  );
}

/** Some 018–022 objects exist but baseline is incomplete (failed mid-apply on shared CI). */
async function isPartialPhase3Schema(): Promise<boolean> {
  if (await isPhase3CiSchemaReady()) return false;
  const any = await psqlScalar(`
    SELECT (
      EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'teleconsultations'
      )
      OR EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'audit_events'
      )
      OR EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'prescriptions'
          AND column_name = 'professional_tenant_id'
      )
      OR EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pharmacies'
          AND column_name = 'endorsed'
      )
    )::text
  `);
  return isTruthyPgBool(any);
}

/**
 * Phase 3 CI schema ready for clinicalPhase3.test.ts (migrations 018–022).
 * When true, re-applying 018–023 is unnecessary and fails on full Neon branches (512 MB).
 */
async function isPhase3CiSchemaReady(): Promise<boolean> {
  const ready = await psqlScalar(`
    SELECT (
      EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'teleconsultations'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'audit_events'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'user_tenants'
          AND column_name = 'status' AND is_nullable = 'NO'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'prescriptions'
          AND column_name = 'professional_tenant_id'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'teleconsultations'
          AND column_name = 'professional_tenant_id'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pharmacies'
          AND column_name = 'endorsed'
      )
    )::text
  `);
  return isTruthyPgBool(ready);
}

/** @deprecated Use isPhase3CiSchemaReady; kept for 023-only skip. */
async function isPhase3BaselineMet(): Promise<boolean> {
  const count = await psqlScalar(`
    SELECT COUNT(*)::text
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND NOT t.tgisinternal
      AND t.tgname IN (
        'trg_prescriptions_sync_attribution_status',
        'trg_teleconsultations_sync_attribution_status',
        'trg_dpc_sync_attribution_status'
      )
  `);
  return count === "3";
}

async function shouldSkipPhase3Migration(name: string): Promise<boolean> {
  if (await isPhase3CiSchemaReady()) return true;

  switch (name) {
    case "migration_018_prescriptions_teleconsultations.sql":
      return (await psqlScalar(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'teleconsultations'
        )::text
      `)).then(isTruthyPgBool);
    case "migration_019_option_c_phase1_schema.sql":
      return (await psqlScalar(`
        SELECT (
          EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'audit_events'
          )
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'user_tenants'
              AND column_name = 'status' AND is_nullable = 'NO'
          )
        )::text
      `)).then(isTruthyPgBool);
    case "migration_020_option_c_phase3_clinical_attribution.sql":
      return (await psqlScalar(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'prescriptions'
            AND column_name = 'professional_tenant_id'
        )::text
      `)).then(isTruthyPgBool);
    case "migration_021_teleconsultation_status_confirmed.sql":
      return (await psqlScalar(`
        SELECT EXISTS (
          SELECT 1 FROM pg_enum e
          JOIN pg_type t ON t.oid = e.enumtypid
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = 'public'
            AND t.typname = 'teleconsultation_status'
            AND e.enumlabel = 'confirmed'
        )::text
      `)).then(isTruthyPgBool);
    case "migration_022_platform_stats_marketplace.sql":
      return (await psqlScalar(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'pharmacies'
            AND column_name = 'endorsed'
        )::text
      `)).then(isTruthyPgBool);
    case "migration_023_option_c_phase4_attribution_status.sql":
      return await isPhase3BaselineMet();
    default:
      return false;
  }
}

const onlyPhase3 = Deno.env.get("CI_PHASE3_ONLY") === "1";
const toApply = onlyPhase3 ? [...PHASE3_CLINICAL_MIGRATIONS] : [...MIGRATIONS];

if (onlyPhase3) {
  console.log(
    "CI_PHASE3_ONLY=1 — applying Phase 3 clinical migrations (018–023) only.",
  );
  if (await isNeonDiskFull()) {
    markPhase3CiSkipped("Neon project size limit reached (512 MB).");
  }
  if (await isPhase3CiSchemaReady()) {
    markPhase3CiSkipped("Phase 3 CI schema already ready (018–022).");
  }
  if (await isPartialPhase3Schema()) {
    markPhase3CiSkipped(
      "Partial 018–022 schema on shared CI branch; skipping re-apply.",
    );
  }
}

for (const name of toApply) {
  const path = join(migrationsDir, name);
  if (onlyPhase3 && await shouldSkipPhase3Migration(name)) {
    console.log(`Skipping ${name} (already applied).`);
    continue;
  }
  console.log(`Applying ${name}...`);
  await runPsql(path);
}
console.log(
  onlyPhase3
    ? "Applied Phase 3 clinical migrations (018–023)."
    : "Applied full clinical + prescription workflow migration chain.",
);
