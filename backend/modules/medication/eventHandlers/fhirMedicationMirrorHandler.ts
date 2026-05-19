/**
 * FHIR Medication mirror — platform medication_catalog → HAPI Medication.
 *
 * Subscribes to medication.catalog.* outbox events emitted on successful
 * import apply (not dry-run, not unchanged-hash skips).
 */

import { createFhirClient, loadFhirConfig } from "../../fhir/fhir.config.ts";
import { FhirClientError } from "../../fhir/fhir.errors.ts";
import {
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "../../fhir/fhir.resourceLinks.ts";
import type { FhirResource } from "../../fhir/fhir.types.ts";
import { toFhirMedication } from "../fhir/medication.mapper.ts";
import { isMedicationFhirMirrorEnabled } from "../fhir/fhirMedicationMirrorConfig.ts";
import {
  MedicationCatalogRepository,
  medicationCatalogRepository,
} from "../repositories/medicationCatalogRepository.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../shared/events/outbox.types.ts";

const RELEVANT_EVENT_TYPES: ReadonlySet<string> = new Set([
  "medication.catalog.created",
  "medication.catalog.updated",
  "medication.catalog.deactivated",
]);

export interface FhirCreateUpdateClient {
  create(resourceType: string, resource: FhirResource): Promise<FhirResource>;
  update(
    resourceType: string,
    id: string,
    resource: FhirResource,
  ): Promise<FhirResource>;
}

export interface FhirMedicationMirrorHandlerOptions {
  fhirClient?: FhirCreateUpdateClient;
  catalogRepository?: MedicationCatalogRepository;
  getFhirId?: typeof getFhirIdForMediloopResource;
  saveLink?: typeof saveFhirResourceLink;
  isEnabled?: () => boolean;
}

function isClientFatal(status: number | undefined): boolean {
  if (status === undefined) return false;
  if (status < 400 || status >= 500) return false;
  if (status === 408 || status === 429) return false;
  return true;
}

export function createFhirMedicationMirrorHandler(
  options: FhirMedicationMirrorHandlerOptions = {},
): OutboxEventHandler {
  const catalogRepo = options.catalogRepository ?? medicationCatalogRepository;
  const getFhirId = options.getFhirId ?? getFhirIdForMediloopResource;
  const saveLink = options.saveLink ?? saveFhirResourceLink;
  const isEnabled = options.isEnabled ??
    (() => loadFhirConfig().enabled && isMedicationFhirMirrorEnabled());

  return {
    name: "fhir.medication-mirror",

    supports(record: OutboxRecord): boolean {
      return RELEVANT_EVENT_TYPES.has(record.eventType);
    },

    async handle(record: OutboxRecord): Promise<void> {
      if (!isEnabled()) {
        console.info(
          "[FHIR medication] Mirror disabled (FHIR_ENABLED and/or MEDICATION_FHIR_MIRROR_ENABLED); skipping",
          { eventId: record.id, aggregateId: record.aggregateId },
        );
        return;
      }

      const catalogId = record.aggregateId;
      const row = await catalogRepo.findById(catalogId);
      if (!row) {
        console.warn(
          "[FHIR medication] Catalog row no longer exists; dropping event",
          { eventId: record.id, catalogId },
        );
        return;
      }

      const forceInactive = record.eventType ===
        "medication.catalog.deactivated";

      const fhirResource = toFhirMedication({
        catalogId: row.id,
        tenantId: "platform",
        reference: {
          code: row.code,
          codeSystem: row.codeSystem,
          name: row.name,
          activeSubstance: row.activeSubstance,
          strength: row.strength,
          dosageForm: row.dosageForm,
          isActive: forceInactive ? false : row.isActive,
        },
        atcCode: row.atcCode,
      });

      if (forceInactive) {
        (fhirResource as { status?: string }).status = "inactive";
      }

      const existingFhirId = await getFhirId({
        mediloopResourceType: "medication_catalog",
        mediloopResourceId: catalogId,
        fhirResourceType: "Medication",
      });

      const client = options.fhirClient ?? createFhirClient();
      let result: FhirResource;
      try {
        if (existingFhirId) {
          result = await client.update(
            "Medication",
            existingFhirId,
            fhirResource,
          );
        } else {
          result = await client.create("Medication", fhirResource);
        }
      } catch (err) {
        if (err instanceof FhirClientError && isClientFatal(err.status)) {
          console.error(
            "[FHIR medication] Non-retryable FHIR error",
            { eventId: record.id, status: err.status, message: err.message },
          );
        }
        throw err;
      }

      if (!result || typeof result.id !== "string") {
        throw new Error(
          "[FHIR medication] FHIR server did not return a resource id",
        );
      }

      await saveLink({
        mediloopResourceType: "medication_catalog",
        mediloopResourceId: catalogId,
        fhirResourceType: "Medication",
        fhirResourceId: result.id,
        fhirVersion: "R4",
      });

      console.info(
        "[FHIR medication] Mirrored catalog row to FHIR Medication",
        {
          eventId: record.id,
          catalogId,
          fhirResourceId: result.id,
          mode: existingFhirId ? "update" : "create",
          eventType: record.eventType,
        },
      );
    },
  };
}
