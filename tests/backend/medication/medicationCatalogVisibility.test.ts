import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isExcludedFromPublicEcommerce,
  isSecuredPrescriptionCatalogRow,
} from "../../../backend/modules/medication/services/medicationCatalogVisibility.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test({
  name: "public ecommerce excludes prescription-required catalog row",
  ...testOpts,
}, () => {
  assertEquals(
    isExcludedFromPublicEcommerce({
      prescriptionRequired: true,
      requiresSecureFlow: false,
      isControlled: false,
    }),
    true,
  );
});

Deno.test({
  name: "public ecommerce excludes secured/controlled catalog row",
  ...testOpts,
}, () => {
  assertEquals(
    isExcludedFromPublicEcommerce({
      prescriptionRequired: false,
      requiresSecureFlow: true,
      isControlled: false,
    }),
    true,
  );
  assertEquals(
    isSecuredPrescriptionCatalogRow({
      prescriptionRequired: false,
      requiresSecureFlow: false,
      isControlled: true,
    }),
    true,
  );
});

Deno.test({
  name: "OTC-like row allowed for public ecommerce filter",
  ...testOpts,
}, () => {
  assertEquals(
    isExcludedFromPublicEcommerce({
      prescriptionRequired: false,
      requiresSecureFlow: false,
      isControlled: false,
    }),
    false,
  );
});
