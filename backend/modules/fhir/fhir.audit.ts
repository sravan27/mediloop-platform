import { loadFhirConfig } from "./fhir.config.ts";
import { postgresService } from "../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../shared/services/transaction.ts";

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
 * Optional knobs for `logFhirAuditEvent`. By default the function swallows
 * DB-write failures (the original Slice 7 / FHIR-integration behaviour) so
 * read-side audit calls never block a clinical operation. Inside a
 * `withTransaction` boundary the caller passes a `runner` AND sets
 * `propagateErrors: true` so a failed audit row triggers the surrounding
 * ROLLBACK rather than orphaning a prescription with no audit trail.
 */
export type FhirAuditOptions = {
  /**
   * Transactional runner inherited from the caller's `withTransaction`. The
   * row is written through this runner instead of the default
   * `postgresService` — so it commits/rolls back with the rest of the
   * transaction's writes.
   */
  runner?: Pick<QueryRunner, "query">;
  /**
   * When `true`, DB-write errors propagate to the caller. Required for
   * transactional call sites that want "all writes succeed or none".
   * Defaults to `false` (legacy fire-and-forget behaviour).
   */
  propagateErrors?: boolean;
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
  options: FhirAuditOptions = {},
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

  const querier = options.runner ?? postgresService;
  try {
    await querier.query(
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
    console.error(
      "[FHIR AUDIT] Failed to persist audit log row:",
      err instanceof Error ? err.message : String(err),
    );
    // Inside a transactional call site we must propagate so the surrounding
    // ROLLBACK kicks in — otherwise a prescription row could exist with no
    // audit trail, which is a compliance breach.
    if (options.propagateErrors) {
      throw err;
    }
  }
}
