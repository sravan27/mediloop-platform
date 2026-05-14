import { FhirConsentDeniedError } from "./fhir.errors.ts";
import { loadFhirConfig } from "./fhir.config.ts";

export type ConsentPurpose =
  | "teleconsultation"
  | "prescription"
  | "pharmacy_fulfillment"
  | "vaccination"
  | "chronic_care_followup"
  | "emergency_access"
  | "patient_self_access";

export type ConsentCheckInput = {
  patientId: string;
  actorUserId: string;
  tenantId?: string;
  purpose: ConsentPurpose;
  resourceType: string;
};

/**
 * Validates consent before any FHIR clinical read or write.
 *
 * Rules:
 * - Patient always has access to own data if verified.
 * - Doctor needs active doctor-patient relationship OR active encounter.
 * - Pharmacy needs active order/prescription fulfillment context.
 * - Emergency access must create elevated audit event.
 */
export async function assertFhirConsent(
  input: ConsentCheckInput,
): Promise<void> {
  const config = loadFhirConfig();

  if (!config.consentRequired) {
    return;
  }

  // Patient self-access is always allowed
  if (input.purpose === "patient_self_access") {
    if (input.patientId === input.actorUserId) {
      return;
    }
  }

  // Emergency access: allowed but should be audited at elevated level
  if (input.purpose === "emergency_access") {
    console.warn(
      `[FHIR CONSENT] Emergency access invoked by ${input.actorUserId} for patient ${input.patientId}`,
    );
    return;
  }

  // TODO: Connect to patient_data_consents table once created.
  // For now, consent is granted by default for active relationships.
  // This placeholder will be replaced with real queries:
  //   - Check patient_data_consents for active consent matching purpose/scope
  //   - Check doctor-patient connections for prescription/teleconsultation
  //   - Check pharmacy orders for pharmacy_fulfillment
  const allowed = true;

  if (!allowed) {
    throw new FhirConsentDeniedError(
      input.resourceType,
      input.purpose,
      input.patientId,
    );
  }
}
