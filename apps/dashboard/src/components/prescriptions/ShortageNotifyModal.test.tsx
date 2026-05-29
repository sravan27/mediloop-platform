/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { itemNeedsShortageNotify } from "@/components/prescriptions/ShortageNotifyModal";
import type { ApiPreparationItemAvailability } from "@/services/pharmacyApi";

function fakeItem(
  overrides: Partial<ApiPreparationItemAvailability>,
): ApiPreparationItemAvailability {
  return {
    prescriptionItemId: "item-1",
    medicationCode: "x",
    medicationCodeSystem: "internal",
    medicationName: "Test",
    prescribedQuantity: 1,
    dosageSummary: "",
    primaryTag: "out_of_stock",
    tags: ["out_of_stock"],
    hasGenericAlternative: false,
    hasPendingSupplierOrder: false,
    stockMatchSource: "none",
    batchExpired: false,
    exactStock: null,
    genericAlternatives: [],
    expectedRestockDate: null,
    ...overrides,
  };
}

describe("itemNeedsShortageNotify", () => {
  it("returns true for out of stock lines", () => {
    expect(itemNeedsShortageNotify(fakeItem({ primaryTag: "out_of_stock" }))).toBe(
      true,
    );
  });

  it("returns true for in stock with generic alternative", () => {
    expect(
      itemNeedsShortageNotify(
        fakeItem({
          primaryTag: "in_stock",
          tags: ["generic_available"],
        }),
      ),
    ).toBe(true);
  });

  it("returns false for fully in stock without generic", () => {
    expect(
      itemNeedsShortageNotify(
        fakeItem({ primaryTag: "in_stock", tags: ["in_stock"] }),
      ),
    ).toBe(false);
  });
});
