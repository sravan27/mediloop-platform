/**
 * Pure-function tests for `validateAssembleInput` (Phase 2 PR 5).
 *
 * The validator implements the kind × patient_choice matrix laid
 * out in the PR design. Each test in this file pins one cell of
 * that matrix or one structural check; together they form the
 * authoritative spec of what the basket endpoint accepts.
 */

import {
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { validateAssembleInput } from "../../../backend/modules/prescriptions/services/orderAssemblyValidator.ts";
import { PrescriptionServiceError } from "../../../backend/modules/prescriptions/services/errors.ts";
import type {
  AssembleOrderInputLine,
  PharmacyStockItem,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";

const RX_ITEM_1 = "11111111-1111-4111-8111-111111111111";
const RX_ITEM_2 = "22222222-2222-4222-8222-222222222222";
const STOCK_GENERIC_1 = "33333333-3333-4333-8333-333333333333";
const STOCK_GENERIC_OTHER_GROUP = "44444444-4444-4444-8444-444444444444";
function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: RX_ITEM_1,
    prescriptionId: "55555555-5555-4555-8555-555555555555",
    medicationCode: "MED-EXACT",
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
    id: STOCK_GENERIC_1,
    pharmacyTenantId: "66666666-6666-4666-8666-666666666666",
    medicationCatalogId: null,
    medicationCode: "MED-GENERIC",
    medicationCodeSystem: "CIS",
    medicationName: "Paracetamol Generic 1000mg",
    activeSubstance: "paracetamol",
    genericGroupCode: "GRP-PARA-1000",
    quantityAvailable: 200,
    quantityReserved: 0,
    reorderThreshold: 5,
    reorderQuantity: 50,
    availabilityStatus: "in_stock",
    supplierReference: null,
    expiryDate: "2027-01-01",
    batchNumber: null,
    unitCost: 1.0,
    salePrice: 2.5,
    reimbursementRate: 65,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as PharmacyStockItem;
}

function makeArgs(opts: {
  items: AssembleOrderInputLine[];
  prescriptionItems?: PrescriptionItem[];
  stockItems?: PharmacyStockItem[];
}) {
  const stockMap = new Map<string, PharmacyStockItem>();
  for (const s of opts.stockItems ?? []) stockMap.set(s.id, s);
  return {
    input: { items: opts.items },
    prescriptionItems: opts.prescriptionItems ?? [fakeItem()],
    resolvedStockItemsById: stockMap,
  };
}

// ---------------------------------------------------------------------------
// Structural shape
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — empty items list → 400 missing_prescription_items", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({ items: [] }))
  );
  assertStrictEquals(err.code, "missing_prescription_items");
});

Deno.test("validateAssembleInput — missing prescription item not in body → 400 missing_prescription_items", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
      }],
      prescriptionItems: [fakeItem(), fakeItem({ id: RX_ITEM_2, medicationName: "Other" })],
    }))
  );
  assertStrictEquals(err.code, "missing_prescription_items");
});

Deno.test("validateAssembleInput — duplicate prescriptionItemId → 400 duplicate_prescription_item", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [
        {
          prescriptionItemId: RX_ITEM_1,
          fulfilmentKind: "exact",
          quantity: 30,
        },
        {
          prescriptionItemId: RX_ITEM_1,
          fulfilmentKind: "unavailable",
          quantity: 0,
        },
      ],
    }))
  );
  assertStrictEquals(err.code, "duplicate_prescription_item");
});

Deno.test("validateAssembleInput — unknown prescriptionItemId → 400 unknown_prescription_item", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: "99999999-9999-4999-8999-999999999999",
        fulfilmentKind: "exact",
        quantity: 30,
      }],
    }))
  );
  assertStrictEquals(err.code, "unknown_prescription_item");
});

Deno.test("validateAssembleInput — non-UUID prescriptionItemId → 400 invalid_prescription_item_id", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: "not-a-uuid",
        fulfilmentKind: "exact",
        quantity: 30,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_prescription_item_id");
});

Deno.test("validateAssembleInput — unknown fulfilment kind → 400 invalid_fulfilment_kind", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "bogus" as never,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_fulfilment_kind");
});

// ---------------------------------------------------------------------------
// Per-kind happy paths
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — exact with full quantity → kind=exact, status=selected, isGenericSubstitution=false, no patient_choice", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "exact",
      quantity: 30,
    }],
  }));
  assertEquals(out.length, 1);
  assertStrictEquals(out[0].fulfilmentKind, "exact");
  assertStrictEquals(out[0].quantity, 30);
  assertStrictEquals(out[0].status, "selected");
  assertStrictEquals(out[0].isGenericSubstitution, false);
  assertStrictEquals(out[0].stockItemId, null);
  assertStrictEquals(out[0].patientChoice, null);
  assertStrictEquals(out[0].dispensedMedicationCode, "MED-EXACT");
});

Deno.test("validateAssembleInput — generic accepted by patient → status=substituted, isGenericSubstitution=true, patient_choice=accepted_generic", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "generic",
      quantity: 30,
      stockItemId: STOCK_GENERIC_1,
      patientChoice: "accepted_generic",
    }],
    stockItems: [fakeStock()],
  }));
  assertStrictEquals(out[0].fulfilmentKind, "generic");
  assertStrictEquals(out[0].status, "substituted");
  assertStrictEquals(out[0].isGenericSubstitution, true);
  assertStrictEquals(out[0].stockItemId, STOCK_GENERIC_1);
  assertStrictEquals(out[0].patientChoice, "accepted_generic");
  assertStrictEquals(out[0].dispensedMedicationCode, "MED-GENERIC");
  assertStrictEquals(out[0].dispensedMedicationName, "Paracetamol Generic 1000mg");
});

Deno.test("validateAssembleInput — generic refused by patient → line goes to kind=unavailable + refused_generic", () => {
  // The pharmacist still needs to record the refusal as a basket
  // outcome (so the patient downstream can see it). The valid model
  // is "kind=unavailable + patientChoice=refused_generic".
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "unavailable",
      quantity: 0,
      patientChoice: "refused_generic",
      unavailableReason: "patient refused generic substitution",
    }],
  }));
  assertStrictEquals(out[0].fulfilmentKind, "unavailable");
  assertStrictEquals(out[0].status, "unavailable");
  assertStrictEquals(out[0].isGenericSubstitution, false);
  assertStrictEquals(out[0].patientChoice, "refused_generic");
  assertStrictEquals(out[0].quantity, 0);
  assertStrictEquals(
    out[0].unavailableReason,
    "patient refused generic substitution",
  );
});

Deno.test("validateAssembleInput — unavailable line, no choice, default quantity 0", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "unavailable",
    }],
  }));
  assertStrictEquals(out[0].status, "unavailable");
  assertStrictEquals(out[0].quantity, 0);
});

Deno.test("validateAssembleInput — deferred line with wants_later_delivery", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "deferred",
      quantity: 0,
      patientChoice: "wants_later_delivery",
    }],
  }));
  assertStrictEquals(out[0].status, "deferred");
  assertStrictEquals(out[0].patientChoice, "wants_later_delivery");
});

Deno.test("validateAssembleInput — partial exact + transfer_remaining_to_other_pharmacy", () => {
  // Classic split scenario: patient takes what's in stock now and
  // routes the rest to another pharmacy.
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "exact",
      quantity: 10,
      patientChoice: "transfer_remaining_to_other_pharmacy",
    }],
  }));
  assertStrictEquals(out[0].quantity, 10);
  assertStrictEquals(out[0].patientChoice, "transfer_remaining_to_other_pharmacy");
});

Deno.test("validateAssembleInput — partial generic + wants_later_delivery", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "generic",
      quantity: 20,
      stockItemId: STOCK_GENERIC_1,
      patientChoice: "wants_later_delivery",
    }],
    stockItems: [fakeStock()],
  }));
  assertStrictEquals(out[0].fulfilmentKind, "generic");
  assertStrictEquals(out[0].quantity, 20);
  assertStrictEquals(out[0].patientChoice, "wants_later_delivery");
});

// ---------------------------------------------------------------------------
// Quantity rules
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — exact with qty > prescribed → 400 quantity_exceeds_prescribed", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 999,
      }],
    }))
  );
  assertStrictEquals(err.code, "quantity_exceeds_prescribed");
});

Deno.test("validateAssembleInput — exact with qty = 0 → 400 invalid_quantity", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 0,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_quantity");
});

Deno.test("validateAssembleInput — exact with negative qty → 400 invalid_quantity", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: -5,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_quantity");
});

Deno.test("validateAssembleInput — unavailable with qty != 0 → 400 invalid_quantity", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "unavailable",
        quantity: 5,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_quantity");
});

// ---------------------------------------------------------------------------
// Generic stock validation
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — generic without stockItemId → 400 stock_item_required_for_generic", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
      }],
    }))
  );
  assertStrictEquals(err.code, "stock_item_required_for_generic");
});

Deno.test("validateAssembleInput — generic with stockItemId not in pharmacy → 400 stock_item_not_in_pharmacy", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: STOCK_GENERIC_1,
      }],
      // No stock items prefetched → map empty → "not in pharmacy"
      stockItems: [],
    }))
  );
  assertStrictEquals(err.code, "stock_item_not_in_pharmacy");
});

Deno.test("validateAssembleInput — generic with stockItemId in wrong generic_group_code → 400 stock_item_wrong_generic_group", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: STOCK_GENERIC_OTHER_GROUP,
      }],
      stockItems: [
        fakeStock({
          id: STOCK_GENERIC_OTHER_GROUP,
          genericGroupCode: "OTHER-GROUP",
        }),
      ],
    }))
  );
  assertStrictEquals(err.code, "stock_item_wrong_generic_group");
});

Deno.test("validateAssembleInput — generic against prescription item with no generic_group_code → 400 no_generic_group_on_prescription_item", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: STOCK_GENERIC_1,
      }],
      prescriptionItems: [fakeItem({ genericGroupCode: null })],
      stockItems: [fakeStock()],
    }))
  );
  assertStrictEquals(err.code, "no_generic_group_on_prescription_item");
});

Deno.test("validateAssembleInput — unavailable with stockItemId → 400 stock_item_not_allowed", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "unavailable",
        stockItemId: STOCK_GENERIC_1,
      }],
      stockItems: [fakeStock()],
    }))
  );
  assertStrictEquals(err.code, "stock_item_not_allowed");
});

// ---------------------------------------------------------------------------
// patient_choice rules (the matrix)
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — exact + accepted_generic → 400 invalid_patient_choice_for_kind", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
        patientChoice: "accepted_generic",
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_patient_choice_for_kind");
});

Deno.test("validateAssembleInput — generic + refused_generic → 400 invalid_patient_choice_for_kind", () => {
  // refused_generic only makes sense when the line is unavailable.
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "generic",
        quantity: 30,
        stockItemId: STOCK_GENERIC_1,
        patientChoice: "refused_generic",
      }],
      stockItems: [fakeStock()],
    }))
  );
  assertStrictEquals(err.code, "invalid_patient_choice_for_kind");
});

Deno.test("validateAssembleInput — exact + wants_later_delivery on FULL qty → 400 patient_choice_requires_partial_quantity", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30, // full
        patientChoice: "wants_later_delivery",
      }],
    }))
  );
  assertStrictEquals(err.code, "patient_choice_requires_partial_quantity");
});

Deno.test("validateAssembleInput — deferred + transfer_remaining_to_other_pharmacy → 400 invalid_patient_choice_for_kind", () => {
  // transfer-remaining is for unavailable / partial only — deferred
  // means "we'll keep trying", not "send elsewhere".
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "deferred",
        patientChoice: "transfer_remaining_to_other_pharmacy",
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_patient_choice_for_kind");
});

Deno.test("validateAssembleInput — invalid patient_choice string → 400 invalid_patient_choice", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
        patientChoice: "yes_please" as never,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_patient_choice");
});

// ---------------------------------------------------------------------------
// Multiple items (mixed bag)
// ---------------------------------------------------------------------------

Deno.test("validateAssembleInput — multi-item mixed kinds normalises each independently", () => {
  const out = validateAssembleInput(makeArgs({
    items: [
      {
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
      },
      {
        prescriptionItemId: RX_ITEM_2,
        fulfilmentKind: "generic",
        quantity: 14,
        stockItemId: STOCK_GENERIC_1,
        patientChoice: "accepted_generic",
      },
    ],
    prescriptionItems: [
      fakeItem(),
      fakeItem({
        id: RX_ITEM_2,
        prescribedQuantity: 14,
        medicationCode: "MED-EXACT-2",
        medicationName: "Amoxicillin 500mg",
        genericGroupCode: "GRP-PARA-1000",
      }),
    ],
    stockItems: [fakeStock()],
  }));
  assertEquals(out.length, 2);
  assertStrictEquals(out[0].fulfilmentKind, "exact");
  assertStrictEquals(out[1].fulfilmentKind, "generic");
  assertStrictEquals(out[1].isGenericSubstitution, true);
  assertStrictEquals(out[1].patientChoice, "accepted_generic");
});

Deno.test("validateAssembleInput — pricing fields surface when provided", () => {
  const out = validateAssembleInput(makeArgs({
    items: [{
      prescriptionItemId: RX_ITEM_1,
      fulfilmentKind: "exact",
      quantity: 30,
      unitPrice: 3.4,
      reimbursementRate: 65,
    }],
  }));
  assertStrictEquals(out[0].unitPrice, 3.4);
  assertStrictEquals(out[0].reimbursementRate, 65);
});

Deno.test("validateAssembleInput — negative unitPrice → 400 invalid_money_field", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
        unitPrice: -1,
      }],
    }))
  );
  assertStrictEquals(err.code, "invalid_money_field");
});

Deno.test("validateAssembleInput — exact with overridden code that mismatches → 400 dispensed_code_mismatch_for_exact", () => {
  const err = assertThrows400(() =>
    validateAssembleInput(makeArgs({
      items: [{
        prescriptionItemId: RX_ITEM_1,
        fulfilmentKind: "exact",
        quantity: 30,
        dispensedMedicationCode: "MED-DIFFERENT",
      }],
    }))
  );
  assertStrictEquals(err.code, "dispensed_code_mismatch_for_exact");
});

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function assertThrows400(fn: () => unknown): PrescriptionServiceError {
  try {
    fn();
  } catch (e) {
    if (e instanceof PrescriptionServiceError) {
      assertStrictEquals(e.status, 400);
      return e;
    }
    throw e;
  }
  throw new Error("expected PrescriptionServiceError");
}

// Sanity check for the assertRejects import (the file uses sync
// validation; this anchors the import so linting doesn't complain
// if we add async variants later).
Deno.test("validateAssembleInput — sync error path is reachable via assertRejects wrapper", async () => {
  await assertRejects(
    () =>
      Promise.resolve().then(() =>
        validateAssembleInput(makeArgs({ items: [] }))
      ),
    PrescriptionServiceError,
  );
});
