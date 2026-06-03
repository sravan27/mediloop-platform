import type { ReimbursementEligibilityAdapter } from "./reimbursementEligibilityAdapter.ts";
import type {
  ReimbursementEligibilityInput,
  ReimbursementEligibilityResult,
} from "../types/reimbursementEligibility.ts";
import { sumOrderLineTotal } from "../utils/reimbursementAmounts.ts";

/**
 * Default LU adapter until CNS eligibility API is integrated (PR 4).
 * Full patient Stripe charge; catalog reimbursement_rate stays informational.
 */
export class DisabledLuxembourgReimbursementAdapter
  implements ReimbursementEligibilityAdapter {
  readonly jurisdiction = "LU" as const;

  async evaluate(
    input: ReimbursementEligibilityInput,
  ): Promise<ReimbursementEligibilityResult> {
    const totalAmount = sumOrderLineTotal(input.lines);
    return {
      status: "not_configured",
      totalAmount,
      coveredAmount: 0,
      patientDueAmount: totalAmount,
      errors: [
        {
          code: "reimbursement_not_configured",
          message:
            "Luxembourg CNS reimbursement is not enabled; patient pays full amount via Stripe.",
        },
      ],
    };
  }
}
