import { describe, expect, it } from "vitest";
import { mapInventoryItemToPresentation } from "./inventoryPresentationAdapter";
import type { ApiPharmacyStockListItem } from "@/services/pharmacyInventoryApi";

const baseItem: ApiPharmacyStockListItem = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  medicationCode: "3400930000000",
  medicationCodeSystem: "CIP13",
  medicationName: "Doliprane",
  medicationCatalogId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  catalogDisplayName: "Doliprane 500 mg (BDPM)",
  batchNumber: "LOT-1",
  quantityAvailable: 2,
  quantityReserved: 1,
  reorderThreshold: 5,
  availabilityStatus: "low_stock",
  isLowStock: true,
  hasPendingSupplierOrder: false,
  expectedRestockDate: null,
  lastMovementAt: null,
  expiryDate: "2026-06-01",
  prescriptionRequired: true,
  securedPrescriptionRequired: false,
  controlledSubstanceFlag: true,
};

describe("inventoryPresentationAdapter", () => {
  it("maps stock quantities and low stock badge", () => {
    const presentation = mapInventoryItemToPresentation(baseItem);
    expect(presentation.title).toBe("Doliprane");
    expect(presentation.priceLabel).toBe("2 on hand");
    expect(presentation.description).toContain("Available 2");
    expect(presentation.description).toContain("Reorder at 5");
    expect(presentation.badges?.some((badge) => badge.label === "Low stock")).toBe(true);
  });

  it("maps regulatory and databank linkage badges", () => {
    const presentation = mapInventoryItemToPresentation(baseItem);
    expect(
      presentation.regulatoryBadges?.some((badge) => badge.label === "Prescription required"),
    ).toBe(true);
    expect(
      presentation.regulatoryBadges?.some((badge) => badge.label === "Controlled"),
    ).toBe(true);
    expect(
      presentation.badges?.some((badge) => badge.label.includes("Doliprane 500 mg")),
    ).toBe(true);
  });

  it("shows expiry warning for near-dated batches", () => {
    const presentation = mapInventoryItemToPresentation({
      ...baseItem,
      expiryDate: "2026-05-25",
    });
    expect(
      presentation.badges?.some((badge) => badge.label === "Expiring soon"),
    ).toBe(true);
  });
});
