import { logFhirAuditEvent } from "../../../fhir/fhir.audit.ts";

export type NationalProviderAuditEvent =
  | "national_provider.link_requested"
  | "national_provider.verified"
  | "national_provider.verification_failed"
  | "national_provider.suspended";

export async function auditNationalProviderEvent(input: {
  actorUserId: string;
  tenantId: string;
  linkId: string;
  event: NationalProviderAuditEvent;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const action =
    input.event === "national_provider.link_requested"
      ? "create" as const
      : input.event === "national_provider.suspended"
        ? "update" as const
        : "update" as const;

  await logFhirAuditEvent({
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    action,
    resourceType: "NationalProviderLink",
    resourceId: input.linkId,
    purpose: input.event,
    outcome: "success",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      event_type: input.event,
      ...input.metadata,
    },
  });
}
