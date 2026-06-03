/**
 * PR 8 — Blocks live Luxembourg CNS reimbursement until compliance review.
 * See docs/compliance/payment-health-data-checklist.md
 */

export class ReimbursementComplianceGateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReimbursementComplianceGateError";
  }
}

function envTruthy(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/**
 * Returns whether Luxembourg reimbursement adapters may run.
 * Throws in production if enabled without compliance sign-off.
 */
export function isLuxembourgReimbursementEnabled(): boolean {
  if (!envTruthy("LUXEMBOURG_REIMBURSEMENT_ENABLED")) {
    return false;
  }
  assertReimbursementComplianceGate();
  return true;
}

/**
 * Call before enabling CNS reimbursement in production.
 */
export function assertReimbursementComplianceGate(): void {
  const nodeEnv = (Deno.env.get("NODE_ENV") ?? "development").toLowerCase();
  const isProd = nodeEnv === "production" || nodeEnv === "prod";

  if (!isProd) {
    return;
  }

  if (!envTruthy("PAYMENT_HEALTH_COMPLIANCE_REVIEWED")) {
    throw new ReimbursementComplianceGateError(
      "LUXEMBOURG_REIMBURSEMENT_ENABLED is set but PAYMENT_HEALTH_COMPLIANCE_REVIEWED is not. " +
        "Complete docs/compliance/payment-health-data-checklist.md before enabling CNS reimbursement in production.",
    );
  }
}
