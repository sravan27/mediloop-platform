import { DisabledFranceReimbursementAdapter } from "./adapters/disabledFranceReimbursementAdapter.ts";
import { DisabledLuxembourgReimbursementAdapter } from "./adapters/disabledLuxembourgReimbursementAdapter.ts";
import type { ReimbursementEligibilityAdapter } from "./adapters/reimbursementEligibilityAdapter.ts";
import type { ReimbursementJurisdiction } from "./types/reimbursementEligibility.ts";
import { assertReimbursementComplianceGate } from "../../payments/services/reimbursementComplianceGate.ts";

function envTruthy(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/** Whether LU reimbursement feature flag is set (does not assert production gate). */
export function isLuxembourgReimbursementFeatureFlagSet(): boolean {
  return envTruthy("LUXEMBOURG_REIMBURSEMENT_ENABLED");
}

/**
 * True only when flag is set AND production compliance gate passes.
 * Safe for checkout amount logic — never throws.
 */
export function canApplyLuxembourgReimbursementCheckout(): boolean {
  if (!isLuxembourgReimbursementFeatureFlagSet()) {
    return false;
  }
  try {
    assertReimbursementComplianceGate();
    return true;
  } catch {
    return false;
  }
}

/**
 * Catalog / UI reimbursement_rate is informational until checkout may use Rail B.
 */
export function reimbursementRateIsInformationalOnly(): boolean {
  return !canApplyLuxembourgReimbursementCheckout();
}

/**
 * Resolves the adapter for a jurisdiction.
 * Live CNS/CPAM APIs are not wired — enabled flag still uses disabled impl until PR 5+.
 */
export function resolveReimbursementEligibilityAdapter(
  jurisdiction: ReimbursementJurisdiction,
): ReimbursementEligibilityAdapter {
  if (jurisdiction === "FR") {
    return new DisabledFranceReimbursementAdapter();
  }

  // PR 4: always disabled impl until a live CNS adapter is registered (PR 5+).
  return new DisabledLuxembourgReimbursementAdapter();
}
