import { createFhirClient } from "../fhir/fhir.config.ts";
import { assertFhirConsent } from "../fhir/fhir.consent.ts";
import { logFhirAuditEvent } from "../fhir/fhir.audit.ts";
import {
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "../fhir/fhir.resourceLinks.ts";
import { toFhirMedicationRequest } from "../fhir/resources/medication-request.mapper.ts";
import { toFhirDocumentReference } from "../fhir/resources/document-reference.mapper.ts";
import type { FhirResource } from "../fhir/fhir.types.ts";

type FhirResourceWithId = FhirResource & { id: string };

export type SyncPrescriptionToFhirInput = {
  prescriptionId: string;
  tenantId: string;
  patientId: string;
  actorUserId: string;
  patientFhirId: string;
  practitionerFhirId: string;
  medicationName: string;
  dosageText: string;
  reasonText?: string;
};

export async function syncPrescriptionToFhir(
  input: SyncPrescriptionToFhirInput,
): Promise<FhirResource> {
  const client = createFhirClient();

  await assertFhirConsent({
    patientId: input.patientId,
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    purpose: "prescription",
    resourceType: "MedicationRequest",
  });

  const medicationRequest = toFhirMedicationRequest({
    id: input.prescriptionId,
    tenantId: input.tenantId,
    patientFhirId: input.patientFhirId,
    practitionerFhirId: input.practitionerFhirId,
    medicationName: input.medicationName,
    dosageText: input.dosageText,
    reasonText: input.reasonText,
  });

  const existingFhirId = await getFhirIdForMediloopResource({
    mediloopResourceType: "prescription",
    mediloopResourceId: input.prescriptionId,
    fhirResourceType: "MedicationRequest",
  });

  const action: "create" | "update" = existingFhirId ? "update" : "create";

  try {
    const result = existingFhirId
      ? await client.update<FhirResourceWithId>(
          "MedicationRequest",
          existingFhirId,
          medicationRequest as unknown as FhirResourceWithId,
        )
      : await client.create<FhirResourceWithId>(
          "MedicationRequest",
          medicationRequest as unknown as FhirResourceWithId,
        );

    await saveFhirResourceLink({
      tenantId: input.tenantId,
      mediloopResourceType: "prescription",
      mediloopResourceId: input.prescriptionId,
      fhirResourceType: "MedicationRequest",
      fhirResourceId: result.id,
    });

    await logFhirAuditEvent({
      actorUserId: input.actorUserId,
      patientId: input.patientId,
      tenantId: input.tenantId,
      action,
      resourceType: "MedicationRequest",
      resourceId: result.id,
      purpose: "prescription",
      outcome: "success",
    });

    return result;
  } catch (error) {
    await logFhirAuditEvent({
      actorUserId: input.actorUserId,
      patientId: input.patientId,
      tenantId: input.tenantId,
      action,
      resourceType: "MedicationRequest",
      resourceId: existingFhirId ?? undefined,
      purpose: "prescription",
      outcome: "failure",
      metadata: {
        error: error instanceof Error ? error.message : String(error),
      },
    });

    throw error;
  }
}

export type SyncPrescriptionDocumentToFhirInput = {
  documentId: string;
  tenantId: string;
  patientId: string;
  actorUserId: string;
  patientFhirId: string;
  practitionerFhirId?: string;
  title: string;
  contentType: string;
  fileUrl: string;
};

export async function syncPrescriptionDocumentToFhir(
  input: SyncPrescriptionDocumentToFhirInput,
): Promise<FhirResource> {
  const client = createFhirClient();

  await assertFhirConsent({
    patientId: input.patientId,
    actorUserId: input.actorUserId,
    tenantId: input.tenantId,
    purpose: "prescription",
    resourceType: "DocumentReference",
  });

  const documentReference = toFhirDocumentReference({
    id: input.documentId,
    tenantId: input.tenantId,
    patientFhirId: input.patientFhirId,
    authorPractitionerFhirId: input.practitionerFhirId,
    title: input.title,
    contentType: input.contentType,
    fileUrl: input.fileUrl,
    documentTypeText: "Prescription",
  });

  const existingFhirId = await getFhirIdForMediloopResource({
    mediloopResourceType: "prescription_document",
    mediloopResourceId: input.documentId,
    fhirResourceType: "DocumentReference",
  });

  const action: "create" | "update" = existingFhirId ? "update" : "create";

  try {
    const result = existingFhirId
      ? await client.update<FhirResourceWithId>(
          "DocumentReference",
          existingFhirId,
          documentReference as unknown as FhirResourceWithId,
        )
      : await client.create<FhirResourceWithId>(
          "DocumentReference",
          documentReference as unknown as FhirResourceWithId,
        );

    await saveFhirResourceLink({
      tenantId: input.tenantId,
      mediloopResourceType: "prescription_document",
      mediloopResourceId: input.documentId,
      fhirResourceType: "DocumentReference",
      fhirResourceId: result.id,
    });

    await logFhirAuditEvent({
      actorUserId: input.actorUserId,
      patientId: input.patientId,
      tenantId: input.tenantId,
      action,
      resourceType: "DocumentReference",
      resourceId: result.id,
      purpose: "prescription",
      outcome: "success",
    });

    return result;
  } catch (error) {
    await logFhirAuditEvent({
      actorUserId: input.actorUserId,
      patientId: input.patientId,
      tenantId: input.tenantId,
      action,
      resourceType: "DocumentReference",
      resourceId: existingFhirId ?? undefined,
      purpose: "prescription",
      outcome: "failure",
      metadata: {
        error: error instanceof Error ? error.message : String(error),
      },
    });

    throw error;
  }
}
