/**
 * PR 5 — Prevent Stripe full charge + CNS claim exceeding order total.
 * @see docs/architecture/pr-5-double-billing-ledger.md
 */

import { roundMoney } from "../../integrations/reimbursement/utils/reimbursementAmounts.ts";

export class DoubleBillingGuardError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DoubleBillingGuardError";
  }
}

export type DoubleBillingCheckInput = {
  totalAmount: number;
  stripePatientAmount: number;
  cnsClaimedAmount: number;
  patientDueAmount?: number;
};

export type DoubleBillingCheckResult = {
  totalAmount: number;
  stripePatientAmount: number;
  cnsClaimedAmount: number;
  patientDueAmount: number;
};

/**
 * Validates: stripe_patient_amount + cns_claimed_amount <= total_amount.
 * Throws DoubleBillingGuardError when violated.
 */
export function assertNoDoubleBilling(
  input: DoubleBillingCheckInput,
): DoubleBillingCheckResult {
  const totalAmount = roundMoney(input.totalAmount);
  const stripePatientAmount = roundMoney(input.stripePatientAmount);
  const cnsClaimedAmount = roundMoney(input.cnsClaimedAmount);
  const patientDueAmount = roundMoney(
    input.patientDueAmount ?? input.stripePatientAmount,
  );

  if (stripePatientAmount < 0 || cnsClaimedAmount < 0 || totalAmount < 0) {
    throw new DoubleBillingGuardError(
      "double_billing_invalid_amounts",
      "Payment split amounts must be non-negative.",
    );
  }

  if (stripePatientAmount + cnsClaimedAmount > totalAmount) {
    throw new DoubleBillingGuardError(
      "double_billing_blocked",
      `Stripe patient amount (${stripePatientAmount}) plus CNS claimed amount (${cnsClaimedAmount}) exceeds order total (${totalAmount}).`,
    );
  }

  if (patientDueAmount !== stripePatientAmount) {
    throw new DoubleBillingGuardError(
      "double_billing_patient_mismatch",
      "Stripe checkout amount must match patient due amount at lock-for-payment.",
    );
  }

  return {
    totalAmount,
    stripePatientAmount,
    cnsClaimedAmount,
    patientDueAmount,
  };
}
