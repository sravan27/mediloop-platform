/**
 * Supplier capability matrix — Track A P0.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  capabilitiesForSupplierRole,
  hasSupplierCapability,
  isSupplierMembershipRole,
} from "../../../backend/modules/supplier/authorization/supplierCapabilities.ts";
import {
  requireSupplierCapability,
} from "../../../backend/modules/supplier/authorization/supplierAuthorization.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type { SupplierActor } from "../../../backend/modules/supplier/types/supplierActor.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const staff: SupplierActor = {
  userId: "u-staff",
  role: "supplier_staff",
  supplierTenantId: "sup-tenant-1",
  membershipId: "mem-1",
};

const admin: SupplierActor = {
  ...staff,
  role: "supplier_admin",
};

Deno.test("supplier_staff has P0 read/fulfil/catalog.read", testOpts, () => {
  assertEquals(hasSupplierCapability("supplier_staff", "supplier.orders.read"), true);
  assertEquals(hasSupplierCapability("supplier_staff", "supplier.orders.fulfil"), true);
  assertEquals(hasSupplierCapability("supplier_staff", "supplier.catalog.read"), true);
});

Deno.test("supplier_admin has catalog.manage; staff does not", testOpts, () => {
  assertEquals(
    hasSupplierCapability("supplier_admin", "supplier.catalog.manage"),
    true,
  );
  assertEquals(
    hasSupplierCapability("supplier_staff", "supplier.catalog.manage"),
    false,
  );
  assertEquals(hasSupplierCapability("supplier_staff", "supplier.catalog.read"), true);
});

Deno.test("pharmacist has no supplier capabilities", testOpts, () => {
  assertEquals(capabilitiesForSupplierRole("pharmacist").size, 0);
  assertEquals(isSupplierMembershipRole("pharmacist"), false);
});

Deno.test("requireSupplierCapability allows staff orders.read", testOpts, () => {
  requireSupplierCapability(staff, "supplier.orders.read");
});

Deno.test("requireSupplierCapability blocks pharmacist", testOpts, () => {
  try {
    requireSupplierCapability(
      { ...staff, role: "pharmacist" },
      "supplier.orders.read",
    );
    throw new Error("expected forbidden");
  } catch (e) {
    if (e instanceof Error && e.message === "expected forbidden") throw e;
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "role_cannot_access_supplier",
    );
  }
});

Deno.test("requireSupplierCapability blocks missing workspace", testOpts, () => {
  try {
    requireSupplierCapability(
      { ...staff, supplierTenantId: "", membershipId: "" },
      "supplier.orders.read",
    );
    throw new Error("expected unauthorized");
  } catch (e) {
    if (e instanceof Error && e.message === "expected unauthorized") throw e;
    assertEquals(e instanceof PrescriptionServiceError, true);
    assertEquals(
      (e as PrescriptionServiceError).code,
      "missing_active_context",
    );
  }
});

Deno.test("requireSupplierCapability allows admin fulfil", testOpts, () => {
  requireSupplierCapability(admin, "supplier.orders.fulfil");
});
