import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  assertNotPublicMarketplacePublishable,
  requiresPrescriptionFlow,
} from "../../../backend/modules/supplier/compliance/supplierProductCompliance.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("requiresPrescriptionFlow for Rx classes", testOpts, () => {
  assertEquals(requiresPrescriptionFlow("prescription_required"), true);
  assertEquals(requiresPrescriptionFlow("otc"), false);
});

Deno.test("rejects public marketplace visibility", testOpts, () => {
  try {
    assertNotPublicMarketplacePublishable({
      regulatoryType: "otc",
      visibility: "public_marketplace",
    });
    throw new Error("expected bad request");
  } catch (e) {
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "invalid_product_visibility",
    );
  }
});

Deno.test("rejects marketplaceVisible flag", testOpts, () => {
  try {
    assertNotPublicMarketplacePublishable({
      regulatoryType: "otc",
      marketplaceVisible: true,
    });
    throw new Error("expected bad request");
  } catch (e) {
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "marketplace_publish_forbidden",
    );
  }
});

Deno.test("Rx cannot be public marketplace listing", testOpts, () => {
  try {
    assertNotPublicMarketplacePublishable({
      regulatoryType: "prescription_required",
      visibility: "public_marketplace",
    });
    throw new Error("expected bad request");
  } catch (e) {
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "invalid_product_visibility",
    );
  }
});
