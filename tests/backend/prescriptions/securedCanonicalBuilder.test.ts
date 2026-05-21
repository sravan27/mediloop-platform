/**
 * Secured canonical payload hashing — determinism.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildSecuredCanonicalPayload } from "../../../backend/modules/prescriptions/services/securedCanonicalBuilder.ts";
import { hashCanonicalValue } from "../../../backend/modules/prescriptions/services/canonicalJson.ts";
import type { Prescription, PrescriptionItem } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("secured canonical hash stable across runs", testOpts, async () => {
  const rx: Prescription = {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "signed",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T12:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T12:00:00.000Z",
  };
  const items: PrescriptionItem[] = [{
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: rx.id,
    medicationCode: "code",
    medicationCodeSystem: "CIP",
    medicationName: "Drug",
    activeSubstance: null,
    dosageForm: null,
    strength: null,
    prescribedQuantity: 1,
    unit: "tab",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
  }];
  const payload = buildSecuredCanonicalPayload(rx, items, null);
  const h1 = await hashCanonicalValue(payload);
  const h2 = await hashCanonicalValue(payload);
  assertEquals(h1, h2);
});
