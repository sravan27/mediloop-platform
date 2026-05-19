/**
 * Pharmacy capability matrix — Inventory PR C foundation.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  capabilitiesForPharmacyRole,
  hasPharmacyCapability,
} from "../../../backend/modules/prescriptions/authorization/pharmacyCapabilities.ts";
import { requirePharmacyCapability } from "../../../backend/modules/prescriptions/authorization/pharmacyAuthorization.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const pharmacist: PrescriptionActor = {
  userId: "u1",
  role: "pharmacist",
  tenantId: "t1",
  membershipId: "m1",
};

const owner: PrescriptionActor = {
  ...pharmacist,
  role: "pharmacy_owner",
};

Deno.test("pharmacist can read stock and proposals but not approve", testOpts, () => {
  assertEquals(hasPharmacyCapability("pharmacist", "pharmacy.stock.read"), true);
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.medication_catalog.read"),
    true,
  );
  assertEquals(hasPharmacyCapability("pharmacist", "pharmacy.stock.adjust"), true);
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.reorder_proposal.read"),
    true,
  );
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.reorder_proposal.approve"),
    false,
  );
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.supplier_order.create"),
    false,
  );
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.supplier_order.submit"),
    false,
  );
  assertEquals(
    hasPharmacyCapability("pharmacist", "pharmacy.supplier_order.receive"),
    true,
  );
});

Deno.test("pharmacy_owner includes approve and supplier order create", testOpts, () => {
  const caps = capabilitiesForPharmacyRole("pharmacy_owner");
  assertEquals(caps.has("pharmacy.reorder_proposal.approve"), true);
  assertEquals(caps.has("pharmacy.supplier_order.create"), true);
  assertEquals(caps.has("pharmacy.supplier_order.submit"), true);
  assertEquals(caps.has("pharmacy.supplier_order.receive"), true);
});

Deno.test("requirePharmacyCapability blocks pharmacist from approve", testOpts, () => {
  try {
    requirePharmacyCapability(pharmacist, "pharmacy.reorder_proposal.approve");
    throw new Error("expected forbidden");
  } catch (e) {
    if (e instanceof Error && e.message === "expected forbidden") throw e;
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "missing_pharmacy_capability",
    );
  }
});

Deno.test("requirePharmacyCapability allows owner supplier order create", testOpts, () => {
  requirePharmacyCapability(owner, "pharmacy.supplier_order.create");
});

Deno.test("requirePharmacyCapability allows pharmacist receive but not submit", testOpts, () => {
  requirePharmacyCapability(pharmacist, "pharmacy.supplier_order.receive");
  try {
    requirePharmacyCapability(pharmacist, "pharmacy.supplier_order.submit");
    throw new Error("expected forbidden");
  } catch (e) {
    if (e instanceof Error && e.message === "expected forbidden") throw e;
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "missing_pharmacy_capability",
    );
  }
});

Deno.test("requirePharmacyCapability allows pharmacist stock read and adjust", testOpts, () => {
  requirePharmacyCapability(pharmacist, "pharmacy.stock.read");
  requirePharmacyCapability(pharmacist, "pharmacy.stock.adjust");
});

Deno.test("requirePharmacyCapability blocks doctor from stock read", testOpts, () => {
  try {
    requirePharmacyCapability(
      { ...pharmacist, role: "doctor" },
      "pharmacy.stock.read",
    );
    throw new Error("expected forbidden");
  } catch (e) {
    if (e instanceof Error && e.message === "expected forbidden") throw e;
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "role_cannot_access_pharmacy",
    );
  }
});

Deno.test("doctor has no pharmacy capabilities", testOpts, () => {
  assertEquals(capabilitiesForPharmacyRole("doctor").size, 0);
});
