/**
 * PR 4 — Rail B reimbursement eligibility (adapter port types).
 * No live CNS claim submission in this slice.
 */

export type ReimbursementJurisdiction = "LU" | "FR";

export type ReimbursementEligibilityStatus =
  | "not_configured"
  | "eligible"
  | "partially_eligible"
  | "rejected"
  | "pending";

export interface ReimbursementEligibilityLineInput {
  medicationId: string;
  quantity: number;
  unitPrice: number;
  reimbursementRate?: number;
  nationalCode?: string;
}

export interface ReimbursementEligibilityInput {
  jurisdiction: ReimbursementJurisdiction;
  patientId: string;
  pharmacyTenantId: string;
  prescriberId?: string;
  prescriptionId?: string;
  orderId: string;
  lines: ReimbursementEligibilityLineInput[];
}

export interface ReimbursementEligibilityError {
  code: string;
  message: string;
}

export interface ReimbursementEligibilityResult {
  status: ReimbursementEligibilityStatus;
  totalAmount: number;
  coveredAmount: number;
  patientDueAmount: number;
  claimReference?: string;
  errors?: ReimbursementEligibilityError[];
}
