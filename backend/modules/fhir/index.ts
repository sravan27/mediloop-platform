export { FhirClient } from "./fhir.client.ts";
export { createFhirClient, loadFhirConfig, resetFhirClient } from "./fhir.config.ts";
export type { FhirConfig } from "./fhir.config.ts";
export { FhirClientError, FhirConsentDeniedError } from "./fhir.errors.ts";
export type { FhirResource, FhirBundle, FhirOperationOutcome } from "./fhir.types.ts";
export { assertFhirConsent } from "./fhir.consent.ts";
export type { ConsentPurpose, ConsentCheckInput } from "./fhir.consent.ts";
export { logFhirAuditEvent } from "./fhir.audit.ts";
export type { FhirAuditInput } from "./fhir.audit.ts";
export {
  deleteFhirResourceLink,
  getFhirIdForMediloopResource,
  saveFhirResourceLink,
} from "./fhir.resourceLinks.ts";
export type {
  FhirResourceLinkInput,
  FhirResourceLinkLookupInput,
} from "./fhir.resourceLinks.ts";
export { FhirService } from "./fhir.service.ts";

export { toFhirPatient } from "./resources/patient.mapper.ts";
export type { MediloopPatientInput } from "./resources/patient.mapper.ts";
export { toFhirPractitioner } from "./resources/practitioner.mapper.ts";
export type { MediloopPractitionerInput } from "./resources/practitioner.mapper.ts";
export { toFhirOrganization } from "./resources/organization.mapper.ts";
export type { MediloopOrganizationInput } from "./resources/organization.mapper.ts";
export { toFhirMedicationRequest } from "./resources/medication-request.mapper.ts";
export type { MediloopMedicationRequestInput } from "./resources/medication-request.mapper.ts";
export { toFhirMedicationDispense } from "./resources/medication-dispense.mapper.ts";
export type { MediloopMedicationDispenseInput } from "./resources/medication-dispense.mapper.ts";
export { toFhirDocumentReference } from "./resources/document-reference.mapper.ts";
export type { MediloopDocumentReferenceInput } from "./resources/document-reference.mapper.ts";
export { toFhirImmunization } from "./resources/immunization.mapper.ts";
export type { MediloopImmunizationInput } from "./resources/immunization.mapper.ts";
export { toFhirObservation } from "./resources/observation.mapper.ts";
export type { MediloopObservationInput } from "./resources/observation.mapper.ts";
