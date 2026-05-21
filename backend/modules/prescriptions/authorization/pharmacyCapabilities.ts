/**
 * Pharmacy capability model — foundation for Inventory PR C (supplier reorder).
 *
 * Roles still gate route access via `requireRole`; capabilities express
 * finer-grained permissions inside the pharmacy workspace so we can
 * evolve toward owner-only supplier actions without scattering role checks.
 */

export type PharmacyCapability =
  | "pharmacy.stock.read"
  | "pharmacy.medication_catalog.read"
  | "pharmacy.marketplace.read"
  | "pharmacy.marketplace.manage"
  | "pharmacy.stock.adjust"
  | "pharmacy.reorder_proposal.read"
  | "pharmacy.reorder_proposal.approve"
  | "pharmacy.supplier_order.read"
  | "pharmacy.supplier_order.create"
  | "pharmacy.supplier_order.submit"
  | "pharmacy.supplier_order.receive";

const PHARMACIST_CAPABILITIES: ReadonlySet<PharmacyCapability> = new Set([
  "pharmacy.stock.read",
  "pharmacy.medication_catalog.read",
  "pharmacy.marketplace.read",
  "pharmacy.marketplace.manage",
  "pharmacy.stock.adjust",
  "pharmacy.reorder_proposal.read",
  "pharmacy.supplier_order.read",
  "pharmacy.supplier_order.receive",
]);

const PHARMACY_OWNER_CAPABILITIES: ReadonlySet<PharmacyCapability> = new Set([
  ...PHARMACIST_CAPABILITIES,
  "pharmacy.reorder_proposal.approve",
  "pharmacy.supplier_order.create",
  "pharmacy.supplier_order.submit",
]);

/**
 * Resolve capabilities for a pharmacy staff role. Unknown roles get an empty set.
 */
export function capabilitiesForPharmacyRole(
  role: string,
): ReadonlySet<PharmacyCapability> {
  const r = role.toLowerCase();
  if (r === "pharmacy_owner") return PHARMACY_OWNER_CAPABILITIES;
  if (r === "pharmacist") return PHARMACIST_CAPABILITIES;
  return new Set();
}

export function hasPharmacyCapability(
  role: string,
  capability: PharmacyCapability,
): boolean {
  return capabilitiesForPharmacyRole(role).has(capability);
}
