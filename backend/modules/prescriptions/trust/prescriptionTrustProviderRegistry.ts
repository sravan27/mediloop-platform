import {
  docapostePrescriptionTrustProvider,
  emailLinkPrescriptionTrustProvider,
  luxtrustPrescriptionTrustProvider,
  mockPrescriptionTrustProvider,
} from "./providers/prescriptionTrustProviders.ts";
import type {
  PrescriptionTrustProvider,
  PrescriptionTrustProviderId,
} from "./types/prescriptionTrustProvider.types.ts";
import {
  getConfiguredPrescriptionTrustProviderId,
  parsePrescriptionTrustProviderId,
} from "./types/prescriptionTrustProvider.types.ts";

const PROVIDERS: Record<
  PrescriptionTrustProviderId,
  PrescriptionTrustProvider
> = {
  email_link: emailLinkPrescriptionTrustProvider,
  mock: mockPrescriptionTrustProvider,
  luxtrust: luxtrustPrescriptionTrustProvider,
  docaposte: docapostePrescriptionTrustProvider,
  manual: emailLinkPrescriptionTrustProvider,
};

export function getPrescriptionTrustProvider(
  id?: PrescriptionTrustProviderId | string | null,
): PrescriptionTrustProvider {
  const providerId = id
    ? parsePrescriptionTrustProviderId(String(id))
    : getConfiguredPrescriptionTrustProviderId();
  return PROVIDERS[providerId] ?? emailLinkPrescriptionTrustProvider;
}

export function listPrescriptionTrustProviders(): PrescriptionTrustProviderId[] {
  return Object.keys(PROVIDERS) as PrescriptionTrustProviderId[];
}
