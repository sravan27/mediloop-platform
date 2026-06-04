export type PaymentReimbursementLedgerStatus =
  | "checkout_pending"
  | "payment_paid"
  | "payment_failed"
  | "payment_expired"
  | "payment_refunded"
  | "chargeback_open"
  | "claim_pending"
  | "claim_accepted"
  | "claim_rejected"
  | "claim_partially_accepted"
  | "claim_cancelled"
  | "claim_corrected"
  | "manual_review_required";

export type PaymentReimbursementLedgerRow = {
  id: string;
  order_id: string;
  prescription_id: string;
  stripe_payment_intent_id: string | null;
  stripe_checkout_session_id: string | null;
  claim_reference: string | null;
  total_amount: string;
  stripe_patient_amount: string;
  cns_claimed_amount: string;
  covered_amount: string;
  patient_due_amount: string;
  status: PaymentReimbursementLedgerStatus;
  created_at: string;
  updated_at: string;
};

export type PaymentReimbursementLedgerDto = {
  id: string;
  orderId: string;
  prescriptionId: string;
  stripePaymentIntentId: string | null;
  stripeCheckoutSessionId: string | null;
  claimReference: string | null;
  totalAmount: number;
  stripePatientAmount: number;
  cnsClaimedAmount: number;
  coveredAmount: number;
  patientDueAmount: number;
  status: PaymentReimbursementLedgerStatus;
  createdAt: string;
  updatedAt: string;
};

export function rowToLedgerDto(
  row: PaymentReimbursementLedgerRow,
): PaymentReimbursementLedgerDto {
  return {
    id: row.id,
    orderId: row.order_id,
    prescriptionId: row.prescription_id,
    stripePaymentIntentId: row.stripe_payment_intent_id,
    stripeCheckoutSessionId: row.stripe_checkout_session_id,
    claimReference: row.claim_reference,
    totalAmount: Number(row.total_amount),
    stripePatientAmount: Number(row.stripe_patient_amount),
    cnsClaimedAmount: Number(row.cns_claimed_amount),
    coveredAmount: Number(row.covered_amount),
    patientDueAmount: Number(row.patient_due_amount),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
