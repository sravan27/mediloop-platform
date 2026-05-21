import type {
  Prescription,
  PrescriptionItem,
} from "../types/index.ts";
import type {
  SecuredCanonicalItem,
  SecuredCanonicalPayload,
} from "../types/securedPrescription.ts";
import { jurisdictionFromCountryCode } from "../types/securedPrescription.ts";

export function buildSecuredCanonicalPayload(
  rx: Prescription,
  items: PrescriptionItem[],
  previousArtifactHash: string | null,
): SecuredCanonicalPayload {
  const issuedAt = rx.signedAt ?? rx.createdAt;
  return {
    schemaVersion: 1,
    prescriptionId: rx.id,
    patientId: rx.patientId,
    prescriberUserId: rx.prescriberUserId,
    professionalTenantId: rx.professionalTenantId,
    jurisdiction: rx.jurisdiction ?? jurisdictionFromCountryCode(rx.countryCode),
    issuedAt,
    expiresAt: rx.expiresAt,
    recurrenceType: rx.recurrenceType,
    securityLevel: "mediloop_secured",
    previousArtifactHash,
    items: items
      .slice()
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(toCanonicalItem),
  };
}

function toCanonicalItem(item: PrescriptionItem): SecuredCanonicalItem {
  return {
    id: item.id,
    medicationCode: item.medicationCode,
    medicationCodeSystem: item.medicationCodeSystem,
    medicationName: item.medicationName,
    prescribedQuantity: item.prescribedQuantity,
    unit: item.unit,
    doseAmount: item.doseAmount,
    doseUnit: item.doseUnit,
    frequencyPerDay: item.frequencyPerDay,
    durationDays: item.durationDays,
    route: item.route,
    instructions: item.instructions,
    structuredDosage: item.structuredDosage,
  };
}
