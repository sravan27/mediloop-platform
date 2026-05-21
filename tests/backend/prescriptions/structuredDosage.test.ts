/**
 * Structured dosage — validation, legacy derivation, refill estimates, canonical.
 */

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deriveLegacyFields,
  estimateRefillQuantity,
  extractConsumptionInputs,
  formatDosageSummary,
  mergeItemDosageFields,
  parseStructuredDosage,
} from "../../../backend/modules/prescriptions/dosage/structuredDosage.ts";
import { buildSecuredCanonicalPayload } from "../../../backend/modules/prescriptions/services/securedCanonicalBuilder.ts";
import type { Prescription, PrescriptionItem } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("parse accepts extensible dose unit with warning", testOpts, () => {
  const r = parseStructuredDosage({
    dose: { quantity: 1, unit: "custom_unit_xyz" },
    frequency: { type: "daily_count", count: 2 },
  });
  assertExists(r.value);
  assertEquals(r.warnings.some((w) => w.includes("dose unit")), true);
  assertEquals(r.requiresManualReview, false);
});

Deno.test("weekly_pattern flags manual review but derives frequency", testOpts, () => {
  const r = parseStructuredDosage({
    frequency: {
      type: "weekly_pattern",
      days: [{ dayOfWeek: 1, doses: 2 }, { dayOfWeek: 4, doses: 2 }],
    },
  });
  assertExists(r.value);
  assertEquals(r.requiresManualReview, true);
  const legacy = deriveLegacyFields(r.value!);
  assertEquals(Math.round((legacy.frequencyPerDay ?? 0) * 10000), 5714);
});

Deno.test("deriveLegacy preserves explicit legacy overrides", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 2, unit: "tablet" },
    frequency: { type: "daily_count", count: 1 },
    duration: { quantity: 10, unit: "day" },
    route: "oral",
    freeTextInstructions: "Take with water",
  }).value!;
  const merged = mergeItemDosageFields({
    structuredDosage: structured,
    frequencyPerDay: 3,
    instructions: "Legacy note",
  });
  assertEquals(merged.legacy.frequencyPerDay, 3);
  assertEquals(merged.legacy.instructions, "Legacy note");
  assertEquals(merged.legacy.doseAmount, 2);
  assertEquals(merged.legacy.durationDays, 10);
});

Deno.test("estimateRefillQuantity uses structured schedule", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 1, unit: "tablet" },
    frequency: { type: "daily_count", count: 2 },
    duration: { quantity: 7, unit: "day" },
  }).value!;
  const est = estimateRefillQuantity({
    structuredDosage: structured,
    prescribedQuantity: 100,
  });
  assertEquals(est.canEstimate, true);
  assertEquals(est.estimatedUnits, 14);
});

Deno.test("PRN without maxPerDay cannot estimate consumption", testOpts, () => {
  const structured = parseStructuredDosage({
    frequency: { type: "prn", reason: "pain" },
  }).value!;
  const c = extractConsumptionInputs({ structuredDosage: structured });
  assertEquals(c.canEstimate, false);
});

Deno.test("backward compat: legacy fields only still format summary", testOpts, () => {
  const summary = formatDosageSummary({
    doseAmount: 1,
    doseUnit: "tablet",
    frequencyPerDay: 2,
    durationDays: 5,
    instructions: "After meals",
  });
  assertEquals(summary.includes("1 tablet"), true);
  assertEquals(summary.includes("2× / day"), true);
});

Deno.test("secured canonical includes structuredDosage", testOpts, () => {
  const structured = parseStructuredDosage({
    dose: { quantity: 500, unit: "mg" },
    frequency: { type: "daily_count", count: 3 },
  }).value!;
  const rx: Prescription = {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: null,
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
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: null,
    doseAmount: 500,
    doseUnit: "mg",
    frequencyPerDay: 3,
    durationDays: null,
    route: "oral",
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: structured,
    createdAt: "2026-05-13T00:00:00.000Z",
  }];
  const payload = buildSecuredCanonicalPayload(rx, items, null);
  assertEquals(payload.items[0].structuredDosage?.frequency?.type, "daily_count");
});
