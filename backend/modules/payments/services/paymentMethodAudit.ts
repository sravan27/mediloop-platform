import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";

export type PaymentMethodAuditEvent =
  | "payment_method.added"
  | "payment_method.removed"
  | "payment_method.default_changed";

export async function auditPaymentMethodEvent(input: {
  actorUserId: string;
  patientUserId: string;
  event: PaymentMethodAuditEvent;
  paymentMethodId: string;
  stripePaymentMethodId?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  const action =
    input.event === "payment_method.removed" ? "delete" as const
      : input.event === "payment_method.default_changed"
        ? "update" as const
        : "create" as const;

  await logFhirAuditEvent({
    actorUserId: input.actorUserId,
    patientId: input.patientUserId,
    action,
    resourceType: "PaymentMethod",
    resourceId: input.paymentMethodId,
    purpose: input.event,
    outcome: "success",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      event_type: input.event,
      stripe_payment_method_id: input.stripePaymentMethodId ?? null,
    },
  });
}
