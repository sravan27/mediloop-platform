import { loadFhirConfig } from "./fhir.config.ts";
import { postgresService } from "../../shared/services/postgresService.ts";

export type FhirAuditInput = {
  actorUserId: string;
  patientId?: string;
  tenantId?: string;
  action: "read" | "create" | "update" | "delete" | "search";
  resourceType: string;
  resourceId?: string;
  purpose: string;
  outcome: "success" | "failure";
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  // Prescription-workflow context (migration_056). All optional — only set
  // when the audited operation is meaningfully tied to one of these aggregates.
  prescriptionId?: string;
  orderId?: string;
  deliveryId?: string;
  actorTenantId?: string;
  actorRole?: string;
};

/**
 * Logs a FHIR access event to Mediloop's `clinical_audit_logs` table.
 *
 * Failures to persist the audit row are logged but never thrown — auditing
 * must never block a clinical operation. The console log line is preserved
 * as a secondary trail during development and as a backstop if the DB write
 * fails.
 */
export async function logFhirAuditEvent(
  input: FhirAuditInput,
): Promise<void> {
  const config = loadFhirConfig();

  if (!config.auditEnabled) {
    return;
  }

  console.info(
    "[FHIR AUDIT]",
    JSON.stringify({
      timestamp: new Date().toISOString(),
      actor: input.actorUserId,
      patient: input.patientId,
      tenant: input.tenantId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      purpose: input.purpose,
      outcome: input.outcome,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    }),
  );

  try {
    await postgresService.query(
      `INSERT INTO clinical_audit_logs (
         tenant_id,
         patient_id,
         actor_user_id,
         action,
         resource_type,
         resource_id,
         purpose,
         outcome,
         ip_address,
         user_agent,
         metadata,
         prescription_id,
         order_id,
         delivery_id,
         actor_tenant_id,
         actor_role
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15, $16)`,
      [
        input.tenantId ?? null,
        input.patientId ?? null,
        input.actorUserId,
        input.action,
        input.resourceType,
        input.resourceId ?? null,
        input.purpose,
        input.outcome,
        input.ipAddress ?? null,
        input.userAgent ?? null,
        JSON.stringify(input.metadata ?? {}),
        input.prescriptionId ?? null,
        input.orderId ?? null,
        input.deliveryId ?? null,
        input.actorTenantId ?? null,
        input.actorRole ?? null,
      ],
    );
  } catch (err) {
    // Never block clinical flow on audit failure — log and move on.
    console.error(
      "[FHIR AUDIT] Failed to persist audit log row:",
      err instanceof Error ? err.message : String(err),
    );
  }
}
