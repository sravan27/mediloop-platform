/**
 * Pure-function validator for `POST /api/pharmacy/prescriptions/
 * :inboxId/assemble-order` input.
 *
 * Lives outside `pharmacyOrderAssemblyService` so the validation
 * matrix can be exhaustively unit-tested without any DB / outbox /
 * audit plumbing.
 *
 * Responsibilities (in order):
 *   1. Structural shape checks (each line has the required fields,
 *      no duplicate prescriptionItemIds, all prescription items are
 *      covered — strict policy, see PR #33 design note).
 *   2. Per-kind constraint matrix (see `assertKindConstraints`).
 *   3. Patient-choice ↔ kind co-occurrence rules.
 *   4. Stock validation — when kind=generic, the chosen stockItemId
 *      must belong to this pharmacy AND share `generic_group_code`
 *      with the prescription item.
 *   5. Quantity bounds (0 for unavailable/deferred; (0, prescribed]
 *      for exact/generic).
 *
 * On success, returns `NormalisedOrderLine[]` ready for the
 * repository UPSERT. On failure, throws `PrescriptionServiceError`
 * with `status=400` and a stable `code` (callers surface as-is).
 */

import { PrescriptionServiceError } from "./errors.ts";
import type {
  AssembleOrderInputLine,
  FulfilmentKind,
  NormalisedOrderLine,
  PatientChoice,
  PharmacyStockItem,
  PrescriptionItem,
} from "../types/index.ts";

const VALID_KINDS: ReadonlySet<FulfilmentKind> = new Set([
  "exact",
  "generic",
  "unavailable",
  "deferred",
]);

const VALID_CHOICES: ReadonlySet<PatientChoice> = new Set([
  "accepted_generic",
  "refused_generic",
  "wants_later_delivery",
  "transfer_remaining_to_other_pharmacy",
]);

/**
 * Which patient_choice values may co-occur with each fulfilment
 * kind. The matrix is intentionally strict — we reject "physically
 * possible" combinations (e.g. `refused_generic` on a kind=generic
 * line) because they encode a contradiction: if the patient refused
 * the substitution, the pharmacist would not have picked
 * kind=generic.
 *
 * Note: `wants_later_delivery` and `transfer_remaining_to_other_pharmacy`
 * are *allowed* on `exact` / `generic` lines too, but only when the
 * dispensed quantity is < prescribed (partial fulfilment). Enforced
 * separately in `assertPatientChoiceVsQuantity`.
 */
const ALLOWED_CHOICES_BY_KIND: Record<
  FulfilmentKind,
  ReadonlySet<PatientChoice | "null">
> = {
  exact: new Set([
    "null",
    "wants_later_delivery",
    "transfer_remaining_to_other_pharmacy",
  ]),
  generic: new Set([
    "null",
    "accepted_generic",
    "wants_later_delivery",
    "transfer_remaining_to_other_pharmacy",
  ]),
  unavailable: new Set([
    "null",
    "refused_generic",
    "wants_later_delivery",
    "transfer_remaining_to_other_pharmacy",
  ]),
  deferred: new Set(["null", "wants_later_delivery"]),
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

/**
 * Validates and normalises the assemble-order input against the
 * full set of prescription items (so we can enforce the "every line
 * covered" rule) and the resolved stock items (so we can verify
 * generic substitutions reference a SKU the pharmacy actually has
 * and that lives in the same `generic_group_code` as the
 * prescription line).
 *
 * `resolvedStockItems` must already be scoped to the acting
 * pharmacy_tenant — the validator does not re-check tenant
 * ownership (that is the repository's job). It only checks the
 * cross-row invariants.
 */
export function validateAssembleInput(args: {
  input: { items: AssembleOrderInputLine[] };
  prescriptionItems: ReadonlyArray<PrescriptionItem>;
  /** All stock items the service prefetched for the candidate
   *  generic SKUs. Keyed by id when looked up. */
  resolvedStockItemsById: ReadonlyMap<string, PharmacyStockItem>;
}): NormalisedOrderLine[] {
  const { input, prescriptionItems, resolvedStockItemsById } = args;

  if (!input || !Array.isArray(input.items)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_body",
      "Request body must include an `items` array.",
    );
  }
  if (input.items.length === 0) {
    throw PrescriptionServiceError.badRequest(
      "missing_prescription_items",
      "Request must cover every prescription item; received zero items.",
    );
  }

  const itemsById = new Map<string, PrescriptionItem>();
  for (const it of prescriptionItems) itemsById.set(it.id, it);

  const seen = new Set<string>();
  const normalised: NormalisedOrderLine[] = [];

  for (let idx = 0; idx < input.items.length; idx++) {
    const raw = input.items[idx];
    if (!raw || typeof raw !== "object") {
      throw PrescriptionServiceError.badRequest(
        "invalid_line",
        `items[${idx}] must be an object.`,
      );
    }

    if (!isUuid(raw.prescriptionItemId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_prescription_item_id",
        `items[${idx}].prescriptionItemId must be a UUID.`,
      );
    }
    if (seen.has(raw.prescriptionItemId)) {
      throw PrescriptionServiceError.badRequest(
        "duplicate_prescription_item",
        `items[${idx}].prescriptionItemId appears more than once: ${raw.prescriptionItemId}.`,
      );
    }
    seen.add(raw.prescriptionItemId);

    const presItem = itemsById.get(raw.prescriptionItemId);
    if (!presItem) {
      throw PrescriptionServiceError.badRequest(
        "unknown_prescription_item",
        `items[${idx}].prescriptionItemId ${raw.prescriptionItemId} does not belong to this prescription.`,
      );
    }

    if (typeof raw.fulfilmentKind !== "string" ||
        !VALID_KINDS.has(raw.fulfilmentKind as FulfilmentKind)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_fulfilment_kind",
        `items[${idx}].fulfilmentKind must be one of: ${[...VALID_KINDS].join(", ")}.`,
      );
    }
    const kind = raw.fulfilmentKind as FulfilmentKind;

    const patientChoice = parsePatientChoice(raw.patientChoice, idx);

    if (!ALLOWED_CHOICES_BY_KIND[kind].has(patientChoice ?? "null")) {
      throw PrescriptionServiceError.badRequest(
        "invalid_patient_choice_for_kind",
        `items[${idx}].patientChoice="${patientChoice}" is not valid for fulfilmentKind="${kind}".`,
      );
    }

    const quantity = assertKindConstraints({
      idx,
      kind,
      rawQuantity: raw.quantity,
      prescribedQuantity: presItem.prescribedQuantity,
      stockItemId: raw.stockItemId ?? null,
      resolvedStockItemsById,
      genericGroupCode: presItem.genericGroupCode,
    });

    assertPatientChoiceVsQuantity({
      idx,
      kind,
      quantity,
      prescribedQuantity: presItem.prescribedQuantity,
      patientChoice,
    });

    const resolvedStock = raw.stockItemId
      ? (resolvedStockItemsById.get(raw.stockItemId) ?? null)
      : null;

    const dispensedMedicationCode = resolveDispensedCode({
      idx,
      kind,
      raw,
      presItem,
      resolvedStock,
    });
    const dispensedMedicationName = resolveDispensedName({
      kind,
      raw,
      presItem,
      resolvedStock,
    });

    normalised.push({
      prescriptionItemId: raw.prescriptionItemId,
      fulfilmentKind: kind,
      quantity,
      stockItemId: kind === "generic" ? raw.stockItemId ?? null : null,
      dispensedMedicationCode,
      dispensedMedicationName,
      isGenericSubstitution: kind === "generic",
      status: kindToItemStatus(kind),
      unavailableReason: kind === "unavailable"
        ? (typeof raw.unavailableReason === "string"
            ? raw.unavailableReason.trim() || null
            : null)
        : null,
      patientChoice,
      unitPrice: parseNullableMoney(raw.unitPrice, idx, "unitPrice"),
      reimbursementRate: parseNullableMoney(
        raw.reimbursementRate,
        idx,
        "reimbursementRate",
      ),
    });
  }

  // Strict "every prescription item covered" check — see PR design
  // note (chose strict_400 to keep idempotency unambiguous).
  if (normalised.length !== prescriptionItems.length) {
    const missing = prescriptionItems
      .filter((p) => !seen.has(p.id))
      .map((p) => p.id);
    throw PrescriptionServiceError.badRequest(
      "missing_prescription_items",
      `Request must cover every prescription item. Missing: ${missing.join(", ")}.`,
      { missing },
    );
  }

  return normalised;
}

// ---------------------------------------------------------------------------
// Per-kind constraint matrix
// ---------------------------------------------------------------------------

function assertKindConstraints(args: {
  idx: number;
  kind: FulfilmentKind;
  rawQuantity: number | undefined;
  prescribedQuantity: number;
  stockItemId: string | null;
  resolvedStockItemsById: ReadonlyMap<string, PharmacyStockItem>;
  genericGroupCode: string | null;
}): number {
  const {
    idx,
    kind,
    rawQuantity,
    prescribedQuantity,
    stockItemId,
    resolvedStockItemsById,
    genericGroupCode,
  } = args;

  switch (kind) {
    case "exact": {
      if (stockItemId != null) {
        // Exact dispense: pharmacist may pin a specific batch, but
        // for PR 5 we don't reserve batches — keep it simple and
        // ignore stockItemId on exact lines.
      }
      const qty = numericQuantity(rawQuantity, idx);
      if (qty <= 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_quantity",
          `items[${idx}].quantity must be > 0 for fulfilmentKind="exact".`,
        );
      }
      if (qty > prescribedQuantity) {
        throw PrescriptionServiceError.badRequest(
          "quantity_exceeds_prescribed",
          `items[${idx}].quantity (${qty}) exceeds prescribed (${prescribedQuantity}).`,
        );
      }
      return qty;
    }
    case "generic": {
      if (!stockItemId) {
        throw PrescriptionServiceError.badRequest(
          "stock_item_required_for_generic",
          `items[${idx}] requires stockItemId when fulfilmentKind="generic".`,
        );
      }
      const stock = resolvedStockItemsById.get(stockItemId);
      if (!stock) {
        // Caller pre-fetches *all* stockItemIds referenced in the
        // body, scoped to actor.tenantId. A missing entry here means
        // the SKU does not belong to this pharmacy.
        throw PrescriptionServiceError.badRequest(
          "stock_item_not_in_pharmacy",
          `items[${idx}].stockItemId ${stockItemId} is not a stock item in this pharmacy.`,
        );
      }
      if (!genericGroupCode) {
        throw PrescriptionServiceError.badRequest(
          "no_generic_group_on_prescription_item",
          `items[${idx}] cannot use a generic substitution: prescription item has no generic_group_code.`,
        );
      }
      if (stock.genericGroupCode !== genericGroupCode) {
        throw PrescriptionServiceError.badRequest(
          "stock_item_wrong_generic_group",
          `items[${idx}].stockItemId belongs to generic_group_code="${stock.genericGroupCode}", expected "${genericGroupCode}".`,
        );
      }
      const qty = numericQuantity(rawQuantity, idx);
      if (qty <= 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_quantity",
          `items[${idx}].quantity must be > 0 for fulfilmentKind="generic".`,
        );
      }
      if (qty > prescribedQuantity) {
        throw PrescriptionServiceError.badRequest(
          "quantity_exceeds_prescribed",
          `items[${idx}].quantity (${qty}) exceeds prescribed (${prescribedQuantity}).`,
        );
      }
      return qty;
    }
    case "unavailable":
    case "deferred": {
      if (stockItemId != null) {
        throw PrescriptionServiceError.badRequest(
          "stock_item_not_allowed",
          `items[${idx}].stockItemId is not allowed for fulfilmentKind="${kind}".`,
        );
      }
      if (rawQuantity != null && rawQuantity !== 0) {
        throw PrescriptionServiceError.badRequest(
          "invalid_quantity",
          `items[${idx}].quantity must be 0 (or omitted) for fulfilmentKind="${kind}".`,
        );
      }
      return 0;
    }
  }
}

// ---------------------------------------------------------------------------
// patient_choice ↔ quantity refinement
// ---------------------------------------------------------------------------

function assertPatientChoiceVsQuantity(args: {
  idx: number;
  kind: FulfilmentKind;
  quantity: number;
  prescribedQuantity: number;
  patientChoice: PatientChoice | null;
}): void {
  const { idx, kind, quantity, prescribedQuantity, patientChoice } = args;
  if (patientChoice == null) return;

  const isPartial = quantity > 0 && quantity < prescribedQuantity;

  if (
    (kind === "exact" || kind === "generic") &&
    (patientChoice === "wants_later_delivery" ||
      patientChoice === "transfer_remaining_to_other_pharmacy")
  ) {
    if (!isPartial) {
      throw PrescriptionServiceError.badRequest(
        "patient_choice_requires_partial_quantity",
        `items[${idx}].patientChoice="${patientChoice}" is only valid when quantity < prescribed (partial fulfilment).`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function parsePatientChoice(
  raw: unknown,
  idx: number,
): PatientChoice | null {
  if (raw == null) return null;
  if (typeof raw !== "string") {
    throw PrescriptionServiceError.badRequest(
      "invalid_patient_choice",
      `items[${idx}].patientChoice must be a string or null.`,
    );
  }
  if (!VALID_CHOICES.has(raw as PatientChoice)) {
    throw PrescriptionServiceError.badRequest(
      "invalid_patient_choice",
      `items[${idx}].patientChoice must be one of: ${[...VALID_CHOICES].join(", ")} or null.`,
    );
  }
  return raw as PatientChoice;
}

function numericQuantity(raw: unknown, idx: number): number {
  if (raw == null) {
    throw PrescriptionServiceError.badRequest(
      "invalid_quantity",
      `items[${idx}].quantity is required.`,
    );
  }
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_quantity",
      `items[${idx}].quantity must be a finite non-negative number.`,
    );
  }
  return n;
}

function parseNullableMoney(
  raw: unknown,
  idx: number,
  field: string,
): number | null {
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
  if (!Number.isFinite(n) || n < 0) {
    throw PrescriptionServiceError.badRequest(
      "invalid_money_field",
      `items[${idx}].${field} must be a finite non-negative number when provided.`,
    );
  }
  return n;
}

function kindToItemStatus(kind: FulfilmentKind) {
  switch (kind) {
    case "exact":
      return "selected" as const;
    case "generic":
      return "substituted" as const;
    case "unavailable":
      return "unavailable" as const;
    case "deferred":
      return "deferred" as const;
  }
}

function resolveDispensedCode(args: {
  idx: number;
  kind: FulfilmentKind;
  raw: AssembleOrderInputLine;
  presItem: PrescriptionItem;
  resolvedStock: PharmacyStockItem | null;
}): string {
  const { idx, kind, raw, presItem, resolvedStock } = args;
  switch (kind) {
    case "exact":
      // exact: keep the prescriber's code. Pharmacist override
      // tolerated only if it matches (defensive).
      if (
        typeof raw.dispensedMedicationCode === "string" &&
        raw.dispensedMedicationCode.trim() !== "" &&
        raw.dispensedMedicationCode !== presItem.medicationCode
      ) {
        throw PrescriptionServiceError.badRequest(
          "dispensed_code_mismatch_for_exact",
          `items[${idx}].dispensedMedicationCode does not match prescribed code for exact fulfilment.`,
        );
      }
      return presItem.medicationCode;
    case "generic":
      return resolvedStock?.medicationCode ??
        (typeof raw.dispensedMedicationCode === "string"
          ? raw.dispensedMedicationCode
          : "");
    case "unavailable":
    case "deferred":
      // No dispense actually happens, but we still need *some* value
      // for the NOT NULL column. Mirror the prescribed code so the
      // line is identifiable in reports.
      return presItem.medicationCode;
  }
}

function resolveDispensedName(args: {
  kind: FulfilmentKind;
  raw: AssembleOrderInputLine;
  presItem: PrescriptionItem;
  resolvedStock: PharmacyStockItem | null;
}): string {
  const { kind, raw, presItem, resolvedStock } = args;
  if (
    typeof raw.dispensedMedicationName === "string" &&
    raw.dispensedMedicationName.trim() !== ""
  ) {
    return raw.dispensedMedicationName.trim();
  }
  if (kind === "generic" && resolvedStock) {
    return resolvedStock.medicationName;
  }
  return presItem.medicationName;
}
