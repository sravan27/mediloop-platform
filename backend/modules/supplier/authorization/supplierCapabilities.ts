/**
 * Supplier capability model — Track A P0 foundation.
 *
 * P0: orders.read, orders.fulfil, catalog.read.
 * P4: catalog.manage (supplier_admin only).
 */

export type SupplierCapability =
  | "supplier.orders.read"
  | "supplier.orders.fulfil"
  | "supplier.catalog.read"
  | "supplier.catalog.manage"
  | "supplier.catalog.import"
  | "supplier.marketplace.read"
  | "supplier.marketplace.manage";

const SUPPLIER_STAFF_CAPABILITIES: ReadonlySet<SupplierCapability> = new Set([
  "supplier.orders.read",
  "supplier.orders.fulfil",
  "supplier.catalog.read",
]);

const SUPPLIER_ADMIN_CAPABILITIES: ReadonlySet<SupplierCapability> = new Set([
  ...SUPPLIER_STAFF_CAPABILITIES,
  "supplier.catalog.manage",
  "supplier.catalog.import",
  "supplier.marketplace.read",
  "supplier.marketplace.manage",
]);

const SUPPLIER_STAFF_WITH_MARKETPLACE_READ: ReadonlySet<SupplierCapability> = new Set([
  ...SUPPLIER_STAFF_CAPABILITIES,
  "supplier.marketplace.read",
]);

export function capabilitiesForSupplierRole(
  role: string,
): ReadonlySet<SupplierCapability> {
  const r = role.toLowerCase();
  if (r === "supplier_admin") return SUPPLIER_ADMIN_CAPABILITIES;
  if (r === "supplier_staff") return SUPPLIER_STAFF_WITH_MARKETPLACE_READ;
  return new Set();
}

export function hasSupplierCapability(
  role: string,
  capability: SupplierCapability,
): boolean {
  return capabilitiesForSupplierRole(role).has(capability);
}

export function isSupplierMembershipRole(role: string): boolean {
  const r = role.toLowerCase();
  return r === "supplier_admin" || r === "supplier_staff";
}
