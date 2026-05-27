import {
  pickSupplierWorkspace,
  setRuntimeActiveContext,
  setStoredActiveContext,
  type ActiveContextSelection,
  type WorkspaceMembershipContext,
} from "@/lib/activeContext";

/** Persist supplier workspace headers when membership exists. */
export function applySupplierPortalContext(
  memberships: WorkspaceMembershipContext[],
): ActiveContextSelection | null {
  const supplier = pickSupplierWorkspace(memberships);
  if (!supplier) return null;
  setStoredActiveContext(supplier);
  setRuntimeActiveContext(supplier);
  return supplier;
}
