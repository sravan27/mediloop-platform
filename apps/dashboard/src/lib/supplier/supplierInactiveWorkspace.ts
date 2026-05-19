import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const INACTIVE_SUPPLIER_CODES = new Set([
  "supplier_tenant_not_active",
  "supplier_tenant_pending",
  "supplier_tenant_suspended",
]);

export function isSupplierInactiveWorkspaceCode(
  code: string | undefined | null,
): boolean {
  if (!code) return false;
  if (INACTIVE_SUPPLIER_CODES.has(code)) return true;
  if (code === "supplier_tenant_not_found") return false;
  return code.startsWith("supplier_tenant_");
}

export function isSupplierInactiveWorkspaceError(
  error: unknown,
): boolean {
  return (
    error instanceof PrescriptionsApiError &&
    isSupplierInactiveWorkspaceCode(error.code)
  );
}
