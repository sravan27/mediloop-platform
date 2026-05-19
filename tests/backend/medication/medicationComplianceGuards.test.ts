import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  evaluatePublicMarketplaceSale,
  requiresSecuredPrescriptionWorkflow,
} from "../../../backend/modules/medication/services/medicationComplianceGuards.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "marketplace blocks direct sale of prescription_required",
  ...testOpts,
}, () => {
  const result = evaluatePublicMarketplaceSale(
    { prescriptionRequired: true },
    { visibility: "public_marketplace", marketplaceDisplayMode: "standard" },
  );
  assertEquals(result.allowed, false);
  if (!result.allowed) {
    assertEquals(result.code, "prescription_not_sold_on_marketplace");
  }
});

Deno.test({
  name: "marketplace allows reference_only for prescription products",
  ...testOpts,
}, () => {
  const result = evaluatePublicMarketplaceSale(
    { prescriptionRequired: true },
    { visibility: "public_marketplace", marketplaceDisplayMode: "reference_only" },
  );
  assertEquals(result.allowed, true);
});

Deno.test({
  name: "B2B visibility not blocked by prescription flag alone",
  ...testOpts,
}, () => {
  const result = evaluatePublicMarketplaceSale(
    { prescriptionRequired: true },
    { visibility: "b2b_supplier_catalogue" },
  );
  assertEquals(result.allowed, true);
});

Deno.test({
  name: "requiresSecuredPrescriptionWorkflow when controlled",
  ...testOpts,
}, () => {
  assertEquals(
    requiresSecuredPrescriptionWorkflow({ isControlled: true }),
    true,
  );
  assertEquals(
    requiresSecuredPrescriptionWorkflow({ requiresSecureFlow: true }),
    true,
  );
});
