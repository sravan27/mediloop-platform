import { postgresService } from "../../shared/services/postgresService.ts";

/**
 * Maps a Mediloop domain entity (e.g. a prescription UUID) to its corresponding
 * FHIR resource (e.g. a MedicationRequest with a specific FHIR id). Lookups go
 * through `fhir_resource_links` (see migration_053_fhir_resource_links.sql).
 *
 * Behaviour:
 *  - `getFhirIdForMediloopResource` returns the existing FHIR id or null.
 *  - `saveFhirResourceLink` upserts the mapping (idempotent on retries).
 *
 * Sync paths should always call `getFhirIdForMediloopResource` first, then
 * either UPDATE the existing FHIR resource or CREATE a new one, and finally
 * `saveFhirResourceLink` with the resulting id. This prevents duplicate
 * resources in HAPI when a workflow is re-run.
 */

export type FhirResourceLinkInput = {
  tenantId?: string;
  mediloopResourceType: string;
  mediloopResourceId: string;
  fhirResourceType: string;
  fhirResourceId: string;
  fhirVersion?: string;
};

export type FhirResourceLinkLookupInput = {
  mediloopResourceType: string;
  mediloopResourceId: string;
  fhirResourceType: string;
};

export async function getFhirIdForMediloopResource(
  input: FhirResourceLinkLookupInput,
): Promise<string | null> {
  const { rows } = await postgresService.query(
    `SELECT fhir_resource_id
       FROM fhir_resource_links
      WHERE mediloop_resource_type = $1
        AND mediloop_resource_id = $2
        AND fhir_resource_type = $3
      LIMIT 1`,
    [
      input.mediloopResourceType,
      input.mediloopResourceId,
      input.fhirResourceType,
    ],
  );

  if (rows.length === 0) {
    return null;
  }

  const value = (rows[0] as Record<string, unknown>).fhir_resource_id;
  return typeof value === "string" ? value : null;
}

export async function saveFhirResourceLink(
  input: FhirResourceLinkInput,
): Promise<void> {
  await postgresService.query(
    `INSERT INTO fhir_resource_links (
       tenant_id,
       mediloop_resource_type,
       mediloop_resource_id,
       fhir_resource_type,
       fhir_resource_id,
       fhir_version
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (mediloop_resource_type, mediloop_resource_id, fhir_resource_type)
     DO UPDATE SET
       fhir_resource_id = EXCLUDED.fhir_resource_id,
       fhir_version = EXCLUDED.fhir_version,
       tenant_id = EXCLUDED.tenant_id,
       updated_at = now()`,
    [
      input.tenantId ?? null,
      input.mediloopResourceType,
      input.mediloopResourceId,
      input.fhirResourceType,
      input.fhirResourceId,
      input.fhirVersion ?? "R4",
    ],
  );
}

export async function deleteFhirResourceLink(
  input: FhirResourceLinkLookupInput,
): Promise<void> {
  await postgresService.query(
    `DELETE FROM fhir_resource_links
      WHERE mediloop_resource_type = $1
        AND mediloop_resource_id = $2
        AND fhir_resource_type = $3`,
    [
      input.mediloopResourceType,
      input.mediloopResourceId,
      input.fhirResourceType,
    ],
  );
}
