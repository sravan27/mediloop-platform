/**
 * Secured artifact expiry policy — env-configurable per jurisdiction.
 *
 * FHIR note: clinical source remains MedicationRequest; secured artifacts may
 * later map to DocumentReference with status driven by revocation/supersession.
 *
 * ## Backend env (optional overrides; unset = defaults below)
 *
 * | Variable | Default | Applies when |
 * |----------|---------|--------------|
 * | `MEDILOOP_SECURED_EXPIRY_FR_DAYS` | 90 | `jurisdiction = FR`, non-controlled |
 * | `MEDILOOP_SECURED_EXPIRY_LU_DAYS` | 90 | `jurisdiction = LU`, non-controlled |
 * | `MEDILOOP_SECURED_EXPIRY_EU_OTHER_DAYS` | 90 | `jurisdiction = EU_OTHER`, non-controlled |
 * | `MEDILOOP_SECURED_EXPIRY_CONTROLLED_DAYS` | 30 | any line `isControlledOrSecured`, or Rx type contains controlled/secured |
 *
 * Effective expiry is `min(policy TTL from now, prescriptions.expires_at)` when
 * `expires_at` is set. Positive integers only; invalid/missing env values fall
 * back to the default for that key.
 *
 * Related (signing, not expiry): `MEDILOOP_DEV_PRESCRIPTION_SIGNER=1` enables the
 * local dev signer only — never set in production.
 */

import type { Jurisdiction } from "../types/statuses.ts";
import type { Prescription, PrescriptionItem } from "../types/prescription.ts";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDays(envKey: string, fallback: number): number {
  const raw = Deno.env.get(envKey);
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function defaultDaysForJurisdiction(jurisdiction: Jurisdiction): number {
  switch (jurisdiction) {
    case "FR":
      return parseDays("MEDILOOP_SECURED_EXPIRY_FR_DAYS", 90);
    case "LU":
      return parseDays("MEDILOOP_SECURED_EXPIRY_LU_DAYS", 90);
    case "EU_OTHER":
      return parseDays("MEDILOOP_SECURED_EXPIRY_EU_OTHER_DAYS", 90);
    default:
      return 90;
  }
}

function controlledDays(): number {
  return parseDays("MEDILOOP_SECURED_EXPIRY_CONTROLLED_DAYS", 30);
}

function isControlledPrescription(
  rx: Prescription,
  items: PrescriptionItem[],
): boolean {
  if (items.some((i) => i.isControlledOrSecured)) return true;
  const t = (rx.prescriptionType ?? "").toLowerCase();
  return t.includes("controlled") || t.includes("secured");
}

/**
 * Compute artifact/token expiry. Uses the earlier of prescription.expiresAt
 * and jurisdiction TTL (stricter when controlled substances are present).
 */
export function computeSecuredArtifactExpiresAt(
  rx: Prescription,
  items: PrescriptionItem[],
  jurisdiction: Jurisdiction,
  nowMs: number = Date.now(),
): string {
  const days = isControlledPrescription(rx, items)
    ? controlledDays()
    : defaultDaysForJurisdiction(jurisdiction);
  const policyExpiry = new Date(nowMs + days * MS_PER_DAY);

  if (rx.expiresAt) {
    const rxExpiry = new Date(rx.expiresAt);
    if (rxExpiry.getTime() < policyExpiry.getTime()) {
      return rxExpiry.toISOString();
    }
  }
  return policyExpiry.toISOString();
}
