/**
 * PR 2 loose-ends checker (read-only DB + static copy/signer gates).
 *
 *   deno run --allow-env --allow-read --allow-net backend/scripts/check-secured-prescription-pr2.ts
 *
 * Exits 0 when all automated checks pass. Manual revoke/re-secure smoke is
 * printed at the end — run once per environment before recurring secured refill.
 */
import { join } from "jsr:@std/path/join";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const conn = Deno.env.get("TEST_DATABASE_URL") ?? Deno.env.get("DATABASE_URL") ?? "";
if (!conn) {
  console.error("Set TEST_DATABASE_URL or DATABASE_URL.");
  Deno.exit(1);
}

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  const icon = ok ? "OK   " : "FAIL ";
  console.log(`  ${icon} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};

console.log("\n[1/4] migration_095 — prescription_verification_attempts");
const table = await postgresService.query(
  `SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'prescription_verification_attempts'`,
);
check("table prescription_verification_attempts", (table.rowCount ?? 0) > 0);

const cols = await postgresService.query(
  `SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'prescription_verification_attempts'`,
);
const colSet = new Set(cols.rows.map((r) => String(r.column_name)));
for (const c of [
  "token_hash_prefix",
  "verification_result",
  "verification_channel",
  "artifact_id",
]) {
  check(`column ${c}`, colSet.has(c));
}

console.log("\n[2/4] migration_094 — secured layer tables/columns");
const artifacts = await postgresService.query(
  `SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'secured_prescription_artifacts'`,
);
check("table secured_prescription_artifacts", (artifacts.rowCount ?? 0) > 0);

const rxCols = await postgresService.query(
  `SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'prescriptions'
      AND column_name IN ('prescription_security_level', 'jurisdiction')`,
);
check(
  "prescriptions.prescription_security_level + jurisdiction",
  (rxCols.rowCount ?? 0) >= 2,
);

console.log("\n[3/4] expiry env defaults (documented in securedPrescriptionExpiry.ts)");
const expiryKeys = [
  ["MEDILOOP_SECURED_EXPIRY_FR_DAYS", "90"],
  ["MEDILOOP_SECURED_EXPIRY_LU_DAYS", "90"],
  ["MEDILOOP_SECURED_EXPIRY_EU_OTHER_DAYS", "90"],
  ["MEDILOOP_SECURED_EXPIRY_CONTROLLED_DAYS", "30"],
] as const;
for (const [key, fallback] of expiryKeys) {
  const v = Deno.env.get(key);
  console.log(`  INFO ${key}=${v ?? `(unset → ${fallback})`}`);
}

console.log("\n[4/4] dev signer gate + secured UI copy (no official QR leak)");
const signerPath = join(
  Deno.cwd(),
  "backend",
  "modules",
  "prescriptions",
  "services",
  "signing",
  "LocalDevPrescriptionSigner.ts",
);
const signerSrc = await Deno.readTextFile(signerPath);
check(
  "MEDILOOP_DEV_PRESCRIPTION_SIGNER gate in LocalDevPrescriptionSigner",
  signerSrc.includes("MEDILOOP_DEV_PRESCRIPTION_SIGNER") &&
    signerSrc.includes("is disabled"),
);

const FORBIDDEN_UI = [
  /official\s+prescription\s+qr/i,
  /cpam\s*\/\s*cns\s+qr/i,
  /national\s+prescription\s+qr/i,
  /encode\s+this\s+as\s+an\s+official/i,
];
const UI_FILES = [
  "apps/dashboard/src/components/prescriptions/SecuredPrescriptionSection.tsx",
  "apps/dashboard/src/components/prescriptions/SecuredPrescriptionPharmacyPanel.tsx",
  "apps/dashboard/src/components/prescriptions/SecuredPrescriptionConfirmationModal.tsx",
];
for (const rel of UI_FILES) {
  const text = await Deno.readTextFile(join(Deno.cwd(), rel));
  const hit = FORBIDDEN_UI.find((re) => re.test(text));
  check(`no forbidden official-QR copy in ${rel}`, !hit, hit?.toString() ?? "");
  check(
    `${rel} disclaims official CPAM/CNS or Mediloop-only wording`,
    /not\s+(?:<\/strong>\s+)?an official|not official|Mediloop (?:verification|QR)/i.test(
      text,
    ),
  );
}

console.log(`
[manual] Revoke / re-secure smoke (one signed prescription)
  Prerequisites: backend running, MEDILOOP_DEV_PRESCRIPTION_SIGNER=1 locally,
  prescription signed + POST .../secure once.

  1. Prescriber detail → Mediloop secured → note artifact id + verification URL.
  2. POST /api/prescriptions/:id/secured-verify { "token": "<from URL>" }
     → expect valid + artifact summary.
  3. POST /api/prescriptions/:id/secured-artifacts/:artifactId/revoke
     → public/authenticated verify → revoked.
  4. POST /api/prescriptions/:id/secure again
     → prior artifact superseded; new token valid; old token → superseded.
`);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  Deno.exit(1);
}
console.log("\nAll automated PR 2 checks passed.");
