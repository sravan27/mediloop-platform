/**
 * Pharmacy marketplace compliance guards — Phase C.
 */

import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertMarketplaceRegulationTypeAllowed,
  isStockEligibleForPharmacyMarketplace,
  defaultMarketplaceRegulationType,
} from "../../../backend/modules/prescriptions/compliance/pharmacyMarketplaceCompliance.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("eligible OTC stock passes marketplace guard", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
    }),
    true,
  );
});

Deno.test("Rx catalog flags block marketplace eligibility", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: true,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
    }),
    false,
  );
});

Deno.test("secured prescription blocks marketplace eligibility", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: false,
      securedPrescriptionRequired: true,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
    }),
    false,
  );
});

Deno.test("controlled substance blocks marketplace eligibility", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: true,
      availabilityStatus: "in_stock",
    }),
    false,
  );
});

Deno.test("catalog marketplace profile blocks when not eligible", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
      catalogMarketplaceEligible: false,
      catalogMarketplaceBlockReason: "prescription_required",
    }),
    false,
  );
});

Deno.test("catalog marketplace profile allows when eligible", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: true,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "in_stock",
      catalogMarketplaceEligible: true,
      catalogMarketplaceBlockReason: null,
    }),
    true,
  );
});

Deno.test("controlled stock status blocks marketplace eligibility", testOpts, () => {
  assertEquals(
    isStockEligibleForPharmacyMarketplace({
      prescriptionRequired: false,
      securedPrescriptionRequired: false,
      controlledSubstanceFlag: false,
      availabilityStatus: "controlled_stock_requires_validation",
    }),
    false,
  );
});

Deno.test("parapharmacy regulation type is allowed for listings", testOpts, () => {
  assertEquals(defaultMarketplaceRegulationType(), "parapharmacy");
  assertMarketplaceRegulationTypeAllowed("otc");
  assertMarketplaceRegulationTypeAllowed("parapharmacy");
  assertMarketplaceRegulationTypeAllowed("medical_device");
});

Deno.test("prescription_required regulation rejected for listings", testOpts, () => {
  assertThrows(
    () => assertMarketplaceRegulationTypeAllowed("prescription_required"),
    PrescriptionServiceError,
    undefined,
  );
});

Deno.test("secured_prescription_required regulation rejected for listings", testOpts, () => {
  assertThrows(
    () => assertMarketplaceRegulationTypeAllowed("secured_prescription_required"),
    PrescriptionServiceError,
    undefined,
  );
});

Deno.test("pharmacy_only regulation rejected for listings", testOpts, () => {
  assertThrows(
    () => assertMarketplaceRegulationTypeAllowed("pharmacy_only"),
    PrescriptionServiceError,
    undefined,
  );
});
