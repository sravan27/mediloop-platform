import type { Prescription } from "../../backend/modules/prescriptions/types/index.ts";
import type {
  PrescriptionWithPartyDisplay,
  UserProfileHint,
} from "../../backend/modules/prescriptions/services/prescriptionPartyDisplay.ts";

export async function passthroughEnrichPrescription(
  rx: Prescription,
): Promise<PrescriptionWithPartyDisplay> {
  return {
    ...rx,
    patientDisplayName: null,
    prescriberDisplayName: null,
    prescriberProfessionalTitle: null,
  };
}

export async function passthroughEnrichPrescriptions(
  items: Prescription[],
): Promise<PrescriptionWithPartyDisplay[]> {
  return Promise.all(items.map(passthroughEnrichPrescription));
}

export async function emptyUserProfileHints(): Promise<
  Map<string, UserProfileHint>
> {
  return new Map();
}

export function activeDeliveryProviderProfile(providerId: string) {
  return {
    id: providerId,
    name: "Test Provider",
    legalName: "Test Provider SA",
    tradingName: null,
    contactEmail: null,
    contactPhone: null,
    businessRegistrationNumber: null,
    operatingCountries: ["LU"],
    serviceAreas: [],
    onboardingStatus: "active" as const,
    policyAcceptedAt: "2026-01-01T00:00:00.000Z",
    policyAcceptedByUserId: null,
    policyVersion: "1",
  };
}

export function activeDeliveryCourier(providerId: string, userId: string) {
  return {
    id: "courier-1",
    deliveryProviderId: providerId,
    userId,
    membershipId: null,
    displayName: "Test Courier",
    phone: null,
    status: "active" as const,
    handlingAckAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

export async function noopRecordAuditEvent(): Promise<void> {
  return;
}
