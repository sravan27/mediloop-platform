/**
 * Medication catalog marketplace profile derivation.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  deriveCatalogMarketplaceProfile,
  productClassFromMetadata,
  regulatoryInputFromNormalizedRecord,
  resolveMarketplaceBlockReason,
} from "../../../backend/modules/medication/services/medicationCatalogMarketplaceProfile.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("Rx catalog row is blocked from marketplace", testOpts, () => {
  const profile = deriveCatalogMarketplaceProfile({
    prescriptionRequired: true,
    requiresSecureFlow: false,
    isControlled: false,
  });
  assertEquals(profile.isMarketplaceEligible, false);
  assertEquals(profile.marketplaceBlockReason, "prescription_required");
  assertEquals(profile.isOtc, false);
});

Deno.test("non-Rx row defaults to OTC marketplace eligible", testOpts, () => {
  const profile = deriveCatalogMarketplaceProfile({
    prescriptionRequired: false,
    requiresSecureFlow: false,
    isControlled: false,
  });
  assertEquals(profile.isMarketplaceEligible, true);
  assertEquals(profile.isOtc, true);
  assertEquals(profile.isParapharmacy, false);
  assertEquals(profile.marketplaceBlockReason, null);
});

Deno.test("parapharmacy hint from metadata", testOpts, () => {
  assertEquals(
    productClassFromMetadata({ productClass: "parapharmacy" }),
    "parapharmacy",
  );
  const input = regulatoryInputFromNormalizedRecord({
    prescriptionRequired: false,
    metadata: { productClass: "wellness" },
  });
  const profile = deriveCatalogMarketplaceProfile(input);
  assertEquals(profile.isParapharmacy, true);
  assertEquals(profile.isOtc, false);
  assertEquals(profile.isMarketplaceEligible, true);
});

Deno.test("controlled substance has highest block priority", testOpts, () => {
  assertEquals(
    resolveMarketplaceBlockReason({
      prescriptionRequired: true,
      requiresSecureFlow: true,
      isControlled: true,
    }),
    "controlled_substance",
  );
});
