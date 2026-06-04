import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import type { PaymentReimbursementLedgerStatus } from "../types/paymentReimbursementLedger.ts";

export type PaymentLifecycleAuditPurpose =
  | "payment.lifecycle.updated"
  | "payment.refund.recorded"
  | "payment.chargeback.opened"
  | "reimbursement.claim.pending"
  | "reimbursement.claim.accepted"
  | "reimbursement.claim.rejected"
  | "reimbursement.claim.partially_accepted"
  | "reimbursement.claim.cancelled"
  | "reimbursement.manual_review_required";

const PURPOSE_BY_STATUS: Partial<
  Record<PaymentReimbursementLedgerStatus, PaymentLifecycleAuditPurpose>
> = {
  payment_paid: "payment.lifecycle.updated",
  payment_failed: "payment.lifecycle.updated",
  payment_expired: "payment.lifecycle.updated",
  payment_refunded: "payment.refund.recorded",
  chargeback_open: "payment.chargeback.opened",
  claim_pending: "reimbursement.claim.pending",
  claim_accepted: "reimbursement.claim.accepted",
  claim_rejected: "reimbursement.claim.rejected",
  claim_partially_accepted: "reimbursement.claim.partially_accepted",
  claim_cancelled: "reimbursement.claim.cancelled",
  claim_corrected: "reimbursement.claim.pending",
  manual_review_required: "reimbursement.manual_review_required",
};

export function auditPurposeForStatus(
  status: PaymentReimbursementLedgerStatus,
): PaymentLifecycleAuditPurpose {
  return PURPOSE_BY_STATUS[status] ?? "payment.lifecycle.updated";
}

export async function auditPaymentReimbursementLifecycle(input: {
  actorUserId: string;
  orderId: string;
  prescriptionId: string;
  tenantId?: string;
  ledgerId: string;
  previousStatus: PaymentReimbursementLedgerStatus | null;
  newStatus: PaymentReimbursementLedgerStatus;
  reason?: string | null;
  stripePaymentIntentId?: string | null;
  stripeCheckoutSessionId?: string | null;
  claimReference?: string | null;
  disputeId?: string | null;
  refundId?: string | null;
  acceptedAmount?: number | null;
  rejectedAmount?: number | null;
  sourceEventId?: string | null;
  sourceEventType?: string | null;
}): Promise<void> {
  const purpose = auditPurposeForStatus(input.newStatus);
  await logFhirAuditEvent({
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    orderId: input.orderId,
    prescriptionId: input.prescriptionId,
    action: "update",
    resourceType: "PaymentReimbursementLedger",
    resourceId: input.ledgerId,
    purpose,
    outcome: "success",
    metadata: {
      event_type: purpose,
      previous_status: input.previousStatus,
      new_status: input.newStatus,
      reason: input.reason ?? null,
      stripe_payment_intent_id: input.stripePaymentIntentId ?? null,
      stripe_checkout_session_id: input.stripeCheckoutSessionId ?? null,
      claim_reference: input.claimReference ?? null,
      dispute_id: input.disputeId ?? null,
      refund_id: input.refundId ?? null,
      accepted_amount: input.acceptedAmount ?? null,
      rejected_amount: input.rejectedAmount ?? null,
      source_event_id: input.sourceEventId ?? null,
      source_event_type: input.sourceEventType ?? null,
    },
  });
}
