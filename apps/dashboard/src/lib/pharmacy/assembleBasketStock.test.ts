import { describe, expect, it } from "vitest";

import {
  assembleStockWarningMessage,
  evaluateAssembleLineStock,
  exactStockAvailable,
} from "./assembleBasketStock";
import type { ApiPreparationItemAvailability } from "@/services/pharmacyApi";

function fakeItem(
  overrides: Partial<ApiPreparationItemAvailability> = {},
): ApiPreparationItemAvailability {
  return {
    prescriptionItemId: "it-1",
    medicationCode: "3400930131701",
    medicationCodeSystem: "CIP13",
    medicationName: "Test med",
    prescribedQuantity: 30,
    dosageSummary: "",
    primaryTag: "in_stock",
    tags: ["in_stock"],
    hasGenericAlternative: false,
    hasPendingSupplierOrder: false,
    stockMatchSource: "medication_catalog",
    batchExpired: false,
    exactStock: {
      stockItemId: "stk-1",
      quantityAvailable: 10,
      reorderThreshold: 5,
      expiryDate: null,
      unitCost: 1,
      salePrice: 2,
      reimbursementRate: 0.65,
    },
    genericAlternatives: [],
    expectedRestockDate: null,
    ...overrides,
  };
}

describe("assembleBasketStock", () => {
  it("flags when exact quantity exceeds on-hand stock", () => {
    const eval_ = evaluateAssembleLineStock(fakeItem(), {
      fulfilmentKind: "exact",
      quantity: "14",
      stockItemId: null,
    });
    expect(eval_.available).toBe(10);
    expect(eval_.exceedsStock).toBe(true);
    expect(assembleStockWarningMessage(fakeItem(), eval_)).toMatch(/10 unit/);
  });

  it("does not warn when quantity is within stock", () => {
    const eval_ = evaluateAssembleLineStock(fakeItem(), {
      fulfilmentKind: "exact",
      quantity: "8",
      stockItemId: null,
    });
    expect(eval_.exceedsStock).toBe(false);
    expect(assembleStockWarningMessage(fakeItem(), eval_)).toBeNull();
  });

  it("returns zero available when no exact stock row exists", () => {
    expect(exactStockAvailable(fakeItem({ exactStock: null }))).toBe(0);
  });
});
