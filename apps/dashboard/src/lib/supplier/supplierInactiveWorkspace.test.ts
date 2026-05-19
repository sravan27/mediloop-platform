import { describe, expect, it } from "vitest";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import {
  isSupplierInactiveWorkspaceCode,
  isSupplierInactiveWorkspaceError,
} from "./supplierInactiveWorkspace";

describe("supplierInactiveWorkspace", () => {
  it("recognizes inactive supplier tenant codes", () => {
    expect(isSupplierInactiveWorkspaceCode("supplier_tenant_not_active")).toBe(
      true,
    );
    expect(isSupplierInactiveWorkspaceCode("supplier_tenant_pending")).toBe(
      true,
    );
    expect(isSupplierInactiveWorkspaceCode("supplier_tenant_suspended")).toBe(
      true,
    );
  });

  it("does not treat not_found as inactive", () => {
    expect(isSupplierInactiveWorkspaceCode("supplier_tenant_not_found")).toBe(
      false,
    );
  });

  it("detects inactive errors from API", () => {
    const err = new PrescriptionsApiError(
      403,
      "supplier_tenant_pending",
      "Pending",
    );
    expect(isSupplierInactiveWorkspaceError(err)).toBe(true);
  });
});
