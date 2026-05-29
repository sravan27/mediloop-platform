/**
 * Pharmacy B2B / inventory operational routes (sidebar + tests).
 */

export const PHARMACY_OPERATIONAL_NAV = {
  prescriptionInbox: {
    path: "/pharmacy/prescriptions",
    label: "Prescription inbox",
  },
  transferRequests: {
    path: "/pharmacy/transfer-requests",
    label: "Transfer requests",
  },
  medicationCatalog: {
    path: "/pharmacy/medication-catalog",
    label: "Medication databank",
  },
  inventory: {
    path: "/pharmacy/inventory",
    label: "Inventory",
  },
  marketplaceProducts: {
    path: "/pharmacy/marketplace-products",
    label: "Marketplace products",
  },
  reorderProposals: {
    path: "/pharmacy/reorder-proposals",
    label: "Reorder Proposals",
  },
  supplierOrders: {
    path: "/pharmacy/supplier-orders",
    label: "Supplier Orders",
  },
  findSuppliers: {
    path: "/pharmacy/find-suppliers",
    label: "Find suppliers",
  },
} as const;

export function isPharmacyOperationalPath(pathname: string): boolean {
  return (
    pathname === PHARMACY_OPERATIONAL_NAV.prescriptionInbox.path ||
    pathname.startsWith(
      `${PHARMACY_OPERATIONAL_NAV.prescriptionInbox.path}/`,
    ) ||
    pathname === PHARMACY_OPERATIONAL_NAV.transferRequests.path ||
    pathname.startsWith(
      `${PHARMACY_OPERATIONAL_NAV.transferRequests.path}/`,
    ) ||
    pathname === PHARMACY_OPERATIONAL_NAV.medicationCatalog.path ||
    pathname === PHARMACY_OPERATIONAL_NAV.inventory.path ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.marketplaceProducts.path) ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.reorderProposals.path) ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.supplierOrders.path) ||
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.findSuppliers.path) ||
    pathname.startsWith("/pharmacy/supplier-catalog")
  );
}

export function pharmacyOperationalNavItemForPath(
  pathname: string,
): keyof typeof PHARMACY_OPERATIONAL_NAV | null {
  if (
    pathname === PHARMACY_OPERATIONAL_NAV.prescriptionInbox.path ||
    pathname.startsWith(
      `${PHARMACY_OPERATIONAL_NAV.prescriptionInbox.path}/`,
    )
  ) {
    return "prescriptionInbox";
  }
  if (
    pathname === PHARMACY_OPERATIONAL_NAV.transferRequests.path ||
    pathname.startsWith(`${PHARMACY_OPERATIONAL_NAV.transferRequests.path}/`)
  ) {
    return "transferRequests";
  }
  if (pathname === PHARMACY_OPERATIONAL_NAV.medicationCatalog.path) {
    return "medicationCatalog";
  }
  if (pathname === PHARMACY_OPERATIONAL_NAV.inventory.path) {
    return "inventory";
  }
  if (pathname.startsWith(PHARMACY_OPERATIONAL_NAV.marketplaceProducts.path)) {
    return "marketplaceProducts";
  }
  if (pathname.startsWith(PHARMACY_OPERATIONAL_NAV.reorderProposals.path)) {
    return "reorderProposals";
  }
  if (pathname.startsWith(PHARMACY_OPERATIONAL_NAV.supplierOrders.path)) {
    return "supplierOrders";
  }
  if (
    pathname.startsWith(PHARMACY_OPERATIONAL_NAV.findSuppliers.path) ||
    pathname.startsWith("/pharmacy/supplier-catalog")
  ) {
    return "findSuppliers";
  }
  return null;
}
