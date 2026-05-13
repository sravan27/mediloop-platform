import { createFhirClient } from "./fhir.config.ts";
import { logFhirAuditEvent } from "./fhir.audit.ts";
import { assertFhirConsent } from "./fhir.consent.ts";
import type { FhirResource } from "./fhir.types.ts";
import type { ConsentPurpose } from "./fhir.consent.ts";

export type FhirResourceLinkInput = {
  tenantId?: string;
  mediloopResourceType: string;
  mediloopResourceId: string;
  fhirResourceType: string;
  fhirResourceId: string;
};

/**
 * High-level service that orchestrates consent → create/update → audit → link
 * for any FHIR resource type.
 */
export class FhirService {
  async syncResource<T extends FhirResource>(opts: {
    resource: T;
    resourceType: string;
    mediloopResourceType: string;
    mediloopResourceId: string;
    tenantId?: string;
    patientId?: string;
    actorUserId: string;
    purpose: ConsentPurpose;
    existingFhirId?: string;
  }): Promise<T> {
    const client = createFhirClient();

    if (opts.patientId) {
      await assertFhirConsent({
        patientId: opts.patientId,
        actorUserId: opts.actorUserId,
        tenantId: opts.tenantId,
        purpose: opts.purpose,
        resourceType: opts.resourceType,
      });
    }

    try {
      let result: T;

      if (opts.existingFhirId) {
        result = await client.update<T>(
          opts.resourceType,
          opts.existingFhirId,
          opts.resource,
        );
      } else {
        result = await client.create<T>(opts.resourceType, opts.resource);
      }

      await logFhirAuditEvent({
        actorUserId: opts.actorUserId,
        patientId: opts.patientId,
        tenantId: opts.tenantId,
        action: opts.existingFhirId ? "update" : "create",
        resourceType: opts.resourceType,
        resourceId: result.id,
        purpose: opts.purpose,
        outcome: "success",
      });

      return result;
    } catch (error) {
      await logFhirAuditEvent({
        actorUserId: opts.actorUserId,
        patientId: opts.patientId,
        tenantId: opts.tenantId,
        action: opts.existingFhirId ? "update" : "create",
        resourceType: opts.resourceType,
        purpose: opts.purpose,
        outcome: "failure",
        metadata: {
          error: error instanceof Error ? error.message : String(error),
        },
      });

      throw error;
    }
  }

  async readResource<T extends FhirResource>(opts: {
    resourceType: string;
    fhirId: string;
    patientId?: string;
    actorUserId: string;
    tenantId?: string;
    purpose: ConsentPurpose;
  }): Promise<T> {
    const client = createFhirClient();

    if (opts.patientId) {
      await assertFhirConsent({
        patientId: opts.patientId,
        actorUserId: opts.actorUserId,
        tenantId: opts.tenantId,
        purpose: opts.purpose,
        resourceType: opts.resourceType,
      });
    }

    try {
      const result = await client.read<T>(opts.resourceType, opts.fhirId);

      await logFhirAuditEvent({
        actorUserId: opts.actorUserId,
        patientId: opts.patientId,
        tenantId: opts.tenantId,
        action: "read",
        resourceType: opts.resourceType,
        resourceId: opts.fhirId,
        purpose: opts.purpose,
        outcome: "success",
      });

      return result;
    } catch (error) {
      await logFhirAuditEvent({
        actorUserId: opts.actorUserId,
        patientId: opts.patientId,
        tenantId: opts.tenantId,
        action: "read",
        resourceType: opts.resourceType,
        resourceId: opts.fhirId,
        purpose: opts.purpose,
        outcome: "failure",
        metadata: {
          error: error instanceof Error ? error.message : String(error),
        },
      });

      throw error;
    }
  }
}
