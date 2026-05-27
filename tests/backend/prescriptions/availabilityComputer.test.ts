/**
 * Pure-function tests for `computeItemAvailability` and
 * `computeOverallStatus` (Phase 2 PR 4 pharmacy preparation).
 *
 * The rules under test (worst-news-first, see availabilityComputer.ts):
 *   1. discontinued exact stock           -> discontinued_or_unavailable
 *   2. no stock OR available === 0
 *      + supplier order pending           -> under_order
 *      + no supplier order                -> out_of_stock
 *   3. available > 0 && available < prescribed -> partially_available
 *   4. available >= prescribed && (available - prescribed) < reorderThreshold
 *                                         -> low_stock
 *   5. otherwise                          -> in_stock
 *
 * Orthogonal:
 *   - hasGenericAlternative = genericAlternatives.length > 0
 *     -> tags include `generic_available` regardless of primary
 *
 * computeOverallStatus:
 *   - all items in_stock or low_stock     -> ready_to_assemble
 *   - any other primary tag               -> needs_attention
 *   - empty list                          -> needs_attention (safe default)
 */

import {
  assertEquals,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  computeItemAvailability,
  computeOverallStatus,
  isBatchExpired,
  type ComputeItemAvailabilityInput,
} from "../../../backend/modules/prescriptions/services/availabilityComputer.ts";
import type {
  MedicationAvailabilityStatus,
  PharmacyStockItem,
  PreparationItemAvailability,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: "item-1",
    prescriptionId: "rx-1",
    medicationCode: "12345",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
    activeSubstance: "paracetamol",
    dosageForm: "tablet",
    strength: "1000mg",
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: "GRP-PARA-1000",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

function fakeStock(
  overrides: Partial<PharmacyStockItem> = {},
): PharmacyStockItem {
  return {
    id: "stock-1",
    pharmacyTenantId: "pharm-1",
    medicationCatalogId: "catalog-1",
    medicationCode: "12345",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 1000mg",
    activeSubstance: "paracetamol",
    genericGroupCode: "GRP-PARA-1000",
    quantityAvailable: 100,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 50,
    availabilityStatus: "in_stock" as MedicationAvailabilityStatus,
    supplierReference: null,
    expiryDate: "2027-01-01",
    batchNumber: null,
    unitCost: 1.5,
    salePrice: 2.5,
    reimbursementRate: 65,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

function defaultInput(
  overrides: Partial<ComputeItemAvailabilityInput> = {},
): ComputeItemAvailabilityInput {
  return {
    item: fakeItem(),
    exactStock: fakeStock(),
    genericAlternatives: [],
    hasPendingSupplierOrder: false,
    expectedRestockDate: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Primary tag rules
// ---------------------------------------------------------------------------

Deno.test("computeItemAvailability — in_stock when plenty above reorder threshold", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 10 }),
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 5 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "in_stock");
  assertEquals(out.tags, ["in_stock"]);
  assertStrictEquals(out.hasGenericAlternative, false);
  assertStrictEquals(out.hasPendingSupplierOrder, false);
});

Deno.test("computeItemAvailability — exactly at reorder threshold counts as in_stock", () => {
  // available - prescribed === reorderThreshold → not "below" threshold
  // (rule: `(available - prescribed) < reorderThreshold`).
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 95 }),
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 5 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "in_stock");
});

Deno.test("computeItemAvailability — low_stock when post-dispense drops below threshold", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 96 }),
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 5 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "low_stock");
  assertEquals(out.tags, ["low_stock"]);
});

Deno.test("computeItemAvailability — low_stock when prescribed == available and reorderThreshold > 0", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 100 }),
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 1 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "low_stock");
});

Deno.test("computeItemAvailability — in_stock when reorderThreshold is 0 and exact match", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 100 }),
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 0 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "in_stock");
});

Deno.test("computeItemAvailability — partially_available when stock < prescribed but > 0", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 30 }),
      exactStock: fakeStock({ quantityAvailable: 12 }),
    }),
  );
  assertStrictEquals(out.primaryTag, "partially_available");
  assertEquals(out.tags, ["partially_available"]);
});

Deno.test("computeItemAvailability — out_of_stock when quantityAvailable === 0 and no supplier order", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({ quantityAvailable: 0 }),
      hasPendingSupplierOrder: false,
    }),
  );
  assertStrictEquals(out.primaryTag, "out_of_stock");
  assertEquals(out.tags, ["out_of_stock"]);
});

Deno.test("computeItemAvailability — out_of_stock when pharmacy never stocked the SKU", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: null,
      hasPendingSupplierOrder: false,
    }),
  );
  assertStrictEquals(out.primaryTag, "out_of_stock");
  assertStrictEquals(out.exactStock, null);
});

Deno.test("computeItemAvailability — under_order upgrades out_of_stock when supplier order pending", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({ quantityAvailable: 0 }),
      hasPendingSupplierOrder: true,
      expectedRestockDate: "2026-05-20",
    }),
  );
  assertStrictEquals(out.primaryTag, "under_order");
  assertEquals(out.tags, ["under_order"]);
  assertStrictEquals(out.expectedRestockDate, "2026-05-20");
  assertStrictEquals(out.hasPendingSupplierOrder, true);
});

Deno.test("computeItemAvailability — under_order also applies when never-stocked but supplier order pending", () => {
  // Stocking a brand-new SKU: no pharmacy_stock_items row yet, but
  // there's an in-flight supplier order — pharmacist should see
  // `under_order` not `out_of_stock`.
  const out = computeItemAvailability(
    defaultInput({
      exactStock: null,
      hasPendingSupplierOrder: true,
      expectedRestockDate: "2026-05-25",
    }),
  );
  assertStrictEquals(out.primaryTag, "under_order");
});

Deno.test("computeItemAvailability — discontinued_or_unavailable wins even with stale on-hand qty", () => {
  // A pharmacy may have leftover stock of a discontinued SKU.
  // We must NOT silently treat that as in_stock — pharmacist must be
  // forced into the substitution decision.
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({ prescribedQuantity: 10 }),
      exactStock: fakeStock({
        quantityAvailable: 100,
        availabilityStatus: "not_stocked_anymore",
      }),
      hasPendingSupplierOrder: true, // even with a pending order
    }),
  );
  assertStrictEquals(out.primaryTag, "discontinued_or_unavailable");
});

// ---------------------------------------------------------------------------
// Generic-alternative annotation (orthogonal flag)
// ---------------------------------------------------------------------------

Deno.test("computeItemAvailability — generic_available added when alternatives exist alongside in_stock", () => {
  const alt = fakeStock({
    id: "stock-alt-1",
    medicationCode: "67890",
    medicationName: "Paracetamol Generic 1000mg",
  });
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({ quantityAvailable: 100, reorderThreshold: 5 }),
      genericAlternatives: [alt],
    }),
  );
  assertStrictEquals(out.primaryTag, "in_stock");
  assertStrictEquals(out.hasGenericAlternative, true);
  assertEquals(out.tags, ["in_stock", "generic_available"]);
  assertEquals(out.genericAlternatives.length, 1);
  assertStrictEquals(out.genericAlternatives[0].stockItemId, "stock-alt-1");
});

Deno.test("computeItemAvailability — generic_available also surfaces with out_of_stock primary", () => {
  const alt = fakeStock({ id: "stock-alt-2" });
  const out = computeItemAvailability(
    defaultInput({
      exactStock: null,
      genericAlternatives: [alt],
    }),
  );
  assertStrictEquals(out.primaryTag, "out_of_stock");
  assertEquals(out.tags, ["out_of_stock", "generic_available"]);
});

Deno.test("computeItemAvailability — generic_available with discontinued exact stock", () => {
  // The most clinically useful combination: prescriber wrote a
  // discontinued SKU, but a generic of the same group is in stock.
  const alt = fakeStock({ id: "stock-alt-3", medicationCode: "99999" });
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({
        availabilityStatus: "not_stocked_anymore",
        quantityAvailable: 0,
      }),
      genericAlternatives: [alt],
    }),
  );
  assertStrictEquals(out.primaryTag, "discontinued_or_unavailable");
  assertStrictEquals(out.hasGenericAlternative, true);
  assertEquals(out.tags, ["discontinued_or_unavailable", "generic_available"]);
});

Deno.test("computeItemAvailability — preserves generic ordering and surfaces price/qty/substance", () => {
  const alt1 = fakeStock({
    id: "stock-alt-1",
    medicationCode: "ALT1",
    medicationName: "Alt1",
    activeSubstance: "paracetamol",
    quantityAvailable: 50,
    unitCost: 0.9,
    salePrice: 1.5,
  });
  const alt2 = fakeStock({
    id: "stock-alt-2",
    medicationCode: "ALT2",
    medicationName: "Alt2",
    quantityAvailable: 10,
  });
  const out = computeItemAvailability(
    defaultInput({
      exactStock: null,
      genericAlternatives: [alt1, alt2],
    }),
  );
  assertEquals(out.genericAlternatives.map((g) => g.stockItemId), [
    "stock-alt-1",
    "stock-alt-2",
  ]);
  assertStrictEquals(out.genericAlternatives[0].quantityAvailable, 50);
  assertStrictEquals(out.genericAlternatives[0].salePrice, 1.5);
  assertStrictEquals(out.genericAlternatives[0].activeSubstance, "paracetamol");
});

// ---------------------------------------------------------------------------
// DTO field passthrough
// ---------------------------------------------------------------------------

Deno.test("computeItemAvailability — surfaces exact stock pricing fields", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({
        id: "stock-7",
        quantityAvailable: 100,
        reorderThreshold: 5,
        unitCost: 1.23,
        salePrice: 4.56,
        reimbursementRate: 65,
        expiryDate: "2027-06-30",
      }),
    }),
  );
  assertStrictEquals(out.exactStock?.stockItemId, "stock-7");
  assertStrictEquals(out.exactStock?.quantityAvailable, 100);
  assertStrictEquals(out.exactStock?.reorderThreshold, 5);
  assertStrictEquals(out.exactStock?.unitCost, 1.23);
  assertStrictEquals(out.exactStock?.salePrice, 4.56);
  assertStrictEquals(out.exactStock?.reimbursementRate, 65);
  assertStrictEquals(out.exactStock?.expiryDate, "2027-06-30");
});

Deno.test("computeItemAvailability — propagates prescription identification fields", () => {
  const out = computeItemAvailability(
    defaultInput({
      item: fakeItem({
        id: "rxi-77",
        medicationCode: "CIS-1",
        medicationCodeSystem: "CIS",
        medicationName: "Some Drug",
        prescribedQuantity: 14,
      }),
    }),
  );
  assertStrictEquals(out.prescriptionItemId, "rxi-77");
  assertStrictEquals(out.medicationCode, "CIS-1");
  assertStrictEquals(out.medicationCodeSystem, "CIS");
  assertStrictEquals(out.medicationName, "Some Drug");
  assertStrictEquals(out.prescribedQuantity, 14);
});

Deno.test("computeItemAvailability — null expectedRestockDate by default", () => {
  const out = computeItemAvailability(defaultInput());
  assertStrictEquals(out.expectedRestockDate, null);
});

// ---------------------------------------------------------------------------
// computeOverallStatus rollup
// ---------------------------------------------------------------------------

function asItem(
  primaryTag: PreparationItemAvailability["primaryTag"],
): PreparationItemAvailability {
  return {
    prescriptionItemId: `id-${primaryTag}`,
    medicationCode: "x",
    medicationCodeSystem: "CIS",
    medicationName: "x",
    prescribedQuantity: 1,
    dosageSummary: "—",
    primaryTag,
    tags: [primaryTag],
    hasGenericAlternative: false,
    hasPendingSupplierOrder: false,
    stockMatchSource: "unavailable",
    batchExpired: false,
    exactStock: null,
    genericAlternatives: [],
    expectedRestockDate: null,
  };
}

Deno.test("computeItemAvailability — catalog-linked stock → medication_catalog", () => {
  const out = computeItemAvailability(defaultInput());
  assertEquals(out.stockMatchSource, "medication_catalog");
  assertEquals(out.batchExpired, false);
});

Deno.test("computeItemAvailability — manual stock without catalog id", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({ medicationCatalogId: null }),
    }),
  );
  assertEquals(out.stockMatchSource, "manual_stock");
});

Deno.test("computeItemAvailability — no exact stock → unavailable", () => {
  const out = computeItemAvailability(
    defaultInput({ exactStock: null }),
  );
  assertEquals(out.stockMatchSource, "unavailable");
});

Deno.test("computeItemAvailability — expired batch flagged", () => {
  const out = computeItemAvailability(
    defaultInput({
      exactStock: fakeStock({ expiryDate: "2020-06-01" }),
    }),
  );
  assertEquals(out.batchExpired, true);
});

Deno.test("isBatchExpired — past date true, future false", () => {
  assertEquals(isBatchExpired("2020-01-01"), true);
  assertEquals(isBatchExpired("2099-12-31"), false);
  assertEquals(isBatchExpired(null), false);
});

Deno.test("computeOverallStatus — all in_stock → ready_to_assemble", () => {
  assertStrictEquals(
    computeOverallStatus([asItem("in_stock"), asItem("in_stock")]),
    "ready_to_assemble",
  );
});

Deno.test("computeOverallStatus — mix of in_stock and low_stock → ready_to_assemble", () => {
  assertStrictEquals(
    computeOverallStatus([asItem("in_stock"), asItem("low_stock")]),
    "ready_to_assemble",
  );
});

Deno.test("computeOverallStatus — any partially_available → needs_attention", () => {
  assertStrictEquals(
    computeOverallStatus([asItem("in_stock"), asItem("partially_available")]),
    "needs_attention",
  );
});

Deno.test("computeOverallStatus — out_of_stock / under_order / discontinued → needs_attention", () => {
  for (const tag of ["out_of_stock", "under_order", "discontinued_or_unavailable"] as const) {
    assertStrictEquals(
      computeOverallStatus([asItem("in_stock"), asItem(tag)]),
      "needs_attention",
      `tag=${tag}`,
    );
  }
});

Deno.test("computeOverallStatus — empty list → needs_attention (safe default)", () => {
  // Defensive: a prescription with zero items shouldn't be flagged
  // as "ready to assemble"; that's almost certainly a data bug we
  // want the pharmacist to investigate.
  assertStrictEquals(computeOverallStatus([]), "needs_attention");
});
