import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";

export async function auditDoubleBillingBlocked(input: {
  actorUserId: string;
  orderId: string;
  prescriptionId: string;
  tenantId?: string;
  totalAmount: number;
  stripePatientAmount: number;
  cnsClaimedAmount: number;
  reason: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  await logFhirAuditEvent({
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    orderId: input.orderId,
    prescriptionId: input.prescriptionId,
    action: "update",
    resourceType: "PaymentReimbursementLedger",
    resourceId: input.orderId,
    purpose: "payment.double_billing_blocked",
    outcome: "failure",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      event_type: "payment.double_billing_blocked",
      total_amount: input.totalAmount,
      stripe_patient_amount: input.stripePatientAmount,
      cns_claimed_amount: input.cnsClaimedAmount,
      reason: input.reason,
    },
  });
}
