import { mockPrescriptionOcrProvider } from "./providers/mockPrescriptionOcrProvider.ts";
import type {
  PrescriptionOcrProvider,
  PrescriptionOcrProviderId,
} from "./types/prescriptionOcrProvider.types.ts";
import {
  getConfiguredPrescriptionOcrProviderId,
  parsePrescriptionOcrProviderId,
} from "./types/prescriptionOcrProvider.types.ts";

const PROVIDERS: Partial<
  Record<PrescriptionOcrProviderId, PrescriptionOcrProvider>
> = {
  mock: mockPrescriptionOcrProvider,
};

export function getPrescriptionOcrProvider(
  id?: PrescriptionOcrProviderId | string | null,
): PrescriptionOcrProvider {
  const providerId = id
    ? parsePrescriptionOcrProviderId(String(id))
    : getConfiguredPrescriptionOcrProviderId();
  const provider = PROVIDERS[providerId];
  if (!provider) {
    throw new Error(
      `Prescription OCR provider "${providerId}" is not available yet (see OCR-B in docs/architecture/prescription-ocr-integration-outline.md).`,
    );
  }
  return provider;
}

export function listPrescriptionOcrProviders(): PrescriptionOcrProviderId[] {
  return Object.keys(PROVIDERS) as PrescriptionOcrProviderId[];
}
