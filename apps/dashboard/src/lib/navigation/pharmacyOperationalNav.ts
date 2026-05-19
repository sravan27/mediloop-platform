/**
 * Pharmacy B2B / inventory operational routes (sidebar + tests).
 */

export const PHARMACY_OPERATIONAL_NAV = {
  inventory: {
    path: "/pharmacy/inventory",
    label: "Inventory",
  },
  reorderProposals: {
    path: "/pharmacy/reorder-proposals",
    label: "Reorder Proposals",
  },
  supplierOrders: {
    path: "/pharmacy/supplier-orders",
    label: "Supplier Orders",
  },
} as const;

export function isPharmacyOperationalPath(pathname: string): boolean {
  return (
    pathname === PHARMACY_OPERATIONAL_NAV.inventory.path ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.reorderProposals.path) ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.supplierOrders.path)
  );
}

export function pharmacyOperationalNavItemForPath(
  pathname: string,
): keyof typeof PHARMACY_OPERATIONAL_NAV | null {
  if (pathname === PHARMACY_OPERATIONAL_NAV.inventory.path) {
    return "inventory";
  }
  if (pathname.startsWith(PHARMACY_OPERATIONAL_NAV.reorderProposals.path)) {
    return "reorderProposals";
  }
  if (pathname.startsWith(PHARMACY_OPERATIONAL_NAV.supplierOrders.path)) {
    return "supplierOrders";
  }
  return null;
}
