import { describe, expect, it } from "vitest";
import {
  PHARMACY_OPERATIONAL_NAV,
  isPharmacyOperationalPath,
  pharmacyOperationalNavItemForPath,
} from "./pharmacyOperationalNav";

describe("pharmacyOperationalNav", () => {
  it("recognizes operational paths", () => {
    expect(isPharmacyOperationalPath("/pharmacy/medication-catalog")).toBe(
      true,
    );
    expect(isPharmacyOperationalPath("/pharmacy/prescriptions")).toBe(true);
    expect(
      isPharmacyOperationalPath("/pharmacy/prescriptions/inbox-1/preparation"),
    ).toBe(true);
    expect(isPharmacyOperationalPath("/pharmacy/transfer-requests")).toBe(true);
    expect(isPharmacyOperationalPath("/pharmacy/inventory")).toBe(true);
    expect(
      isPharmacyOperationalPath("/pharmacy/marketplace-products"),
    ).toBe(true);
    expect(isPharmacyOperationalPath("/pharmacy/reorder-proposals")).toBe(
      true,
    );
    expect(
      isPharmacyOperationalPath("/pharmacy/supplier-orders?orderId=x"),
    ).toBe(true);
    expect(isPharmacyOperationalPath("/pharmacy/find-suppliers")).toBe(true);
    expect(isPharmacyOperationalPath("/supplier/orders")).toBe(false);
    expect(isPharmacyOperationalPath("/dashboard")).toBe(false);
  });

  it("maps paths to nav item keys", () => {
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/prescriptions"),
    ).toBe("prescriptionInbox");
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/transfer-requests"),
    ).toBe("transferRequests");
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/medication-catalog"),
    ).toBe("medicationCatalog");
    expect(pharmacyOperationalNavItemForPath("/pharmacy/inventory")).toBe(
      "inventory",
    );
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/marketplace-products"),
    ).toBe("marketplaceProducts");
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/reorder-proposals"),
    ).toBe("reorderProposals");
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/supplier-orders"),
    ).toBe("supplierOrders");
    expect(
      pharmacyOperationalNavItemForPath("/pharmacy/find-suppliers"),
    ).toBe("findSuppliers");
  });

  it("uses consistent labels", () => {
    expect(PHARMACY_OPERATIONAL_NAV.reorderProposals.label).toBe(
      "Reorder Proposals",
    );
    expect(PHARMACY_OPERATIONAL_NAV.supplierOrders.label).toBe(
      "Supplier Orders",
    );
  });
});
