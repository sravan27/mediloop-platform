import type {
  ReimbursementEligibilityInput,
  ReimbursementEligibilityResult,
  ReimbursementEligibilityStatus,
} from "./types/reimbursementEligibility.ts";
import {
  canApplyLuxembourgReimbursementCheckout,
  resolveReimbursementEligibilityAdapter,
} from "./reimbursementEligibilityResolver.ts";
import { roundMoney } from "./utils/reimbursementAmounts.ts";

const APPLICABLE_CO_PAY_STATUSES: ReadonlySet<ReimbursementEligibilityStatus> =
  new Set(["eligible", "partially_eligible"]);

/**
 * Evaluate Rail B eligibility for an order (no side effects, no CNS HTTP).
 */
export async function evaluateReimbursementEligibility(
  input: ReimbursementEligibilityInput,
): Promise<ReimbursementEligibilityResult> {
  const adapter = resolveReimbursementEligibilityAdapter(input.jurisdiction);
  return await adapter.evaluate(input);
}

/**
 * Stripe checkout amount for lock-for-payment.
 * PR 4: remains full total unless LU flag + gate pass AND adapter returns co-pay status.
 */
export function resolveCheckoutPatientDueAmount(
  eligibility: ReimbursementEligibilityResult,
  options: { jurisdiction: "LU" | "FR" },
): { patientDueAmount: number; reimbursedAmount: number } {
  const totalAmount = roundMoney(eligibility.totalAmount);

  if (
    options.jurisdiction === "LU" &&
    canApplyLuxembourgReimbursementCheckout() &&
    APPLICABLE_CO_PAY_STATUSES.has(eligibility.status)
  ) {
    const patientDueAmount = roundMoney(eligibility.patientDueAmount);
    const reimbursedAmount = roundMoney(
      Math.max(0, totalAmount - patientDueAmount),
    );
    return { patientDueAmount, reimbursedAmount };
  }

  return {
    patientDueAmount: totalAmount,
    reimbursedAmount: 0,
  };
}
