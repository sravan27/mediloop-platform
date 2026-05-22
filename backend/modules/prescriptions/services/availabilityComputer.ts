import { formatDosageSummary } from "../dosage/structuredDosage.ts";
import type {
  PharmacyStockItem,
  PreparationAvailabilityTag,
  PreparationExactStock,
  PreparationGenericAlternative,
  PreparationItemAvailability,
  PreparationPrimaryTag,
  PreparationStockMatchSource,
  PrescriptionItem,
} from "../types/index.ts";

function resolveStockMatchSource(
  exactStock: PharmacyStockItem | null,
  isDiscontinued: boolean,
): PreparationStockMatchSource {
  if (isDiscontinued || exactStock == null) return "unavailable";
  return exactStock.medicationCatalogId
    ? "medication_catalog"
    : "manual_stock";
}

/** UTC date comparison — expiry on or before today counts as expired. */
export function isBatchExpired(expiryDate: string | null): boolean {
  if (!expiryDate) return false;
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return false;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  exp.setUTCHours(0, 0, 0, 0);
  return exp.getTime() <= today.getTime();
}

/**
 * Pure helpers that decide what availability tag(s) apply to a single
 * prescription line, given a snapshot of the pharmacy's current stock
 * + supplier-order backlog. Kept side-effect-free so the rules can be
 * exhaustively unit-tested without DB / outbox / audit plumbing.
 *
 * The rules are encoded in `computeItemAvailability` in worst-news-
 * first order — see the comments there for the exact precedence.
 */

export interface ComputeItemAvailabilityInput {
  item: PrescriptionItem;
  /**
   * Aggregated stock row for the exact (code, codeSystem). Null when
   * the pharmacy never stocked the SKU. An object with
   * `quantityAvailable: 0` means "we used to stock it but currently
   * have none on hand", which is treated as `out_of_stock` (or
   * `under_order` if a supplier order is pending).
   */
  exactStock: PharmacyStockItem | null;
  /**
   * Already filtered to "alternative" rows — must NOT include the
   * exact `(code, codeSystem)`, and only rows with
   * `quantityAvailable > 0` and not discontinued.
   */
  genericAlternatives: PharmacyStockItem[];
  /**
   * Set by the service from `PharmacyStockRepository
   * .findPendingSupplierOrderInfo`. When true, we upgrade
   * `out_of_stock` -> `under_order`.
   */
  hasPendingSupplierOrder: boolean;
  /**
   * Earliest expected delivery date across the pharmacy's open
   * supplier-order lines for this medication. Surfaced as-is on
   * the response so the pharmacist UI can say "expected by 2026-05-20".
   */
  expectedRestockDate: string | null;
}

/**
 * Compute the per-line availability for a single prescription item.
 *
 * Precedence rules (worst news first — once a rule matches, we stop):
 *
 *   1. The exact SKU is marked discontinued
 *      ({@link PharmacyStockItem.availabilityStatus} = "not_stocked_anymore")
 *      → `discontinued_or_unavailable`.
 *
 *      We never silently dispense a discontinued SKU even if a stale
 *      `quantity_available` lingers. The pharmacist must explicitly
 *      pick a generic alternative.
 *
 *   2. `exactStock` is null or `quantityAvailable === 0`
 *      → `under_order`  (when a supplier order is in flight)
 *      → `out_of_stock` (otherwise)
 *
 *   3. `quantityAvailable < prescribedQuantity`
 *      → `partially_available`
 *
 *   4. `quantityAvailable - prescribedQuantity < reorderThreshold`
 *      → `low_stock`
 *
 *      Distinct from `partially_available`: we *can* dispense the
 *      prescribed quantity right now, but doing so would drop us
 *      below the reorder threshold. Effectively a "warning" tag.
 *
 *   5. Default → `in_stock`.
 *
 * `hasGenericAlternative` is an orthogonal flag — it can co-occur
 * with *any* primary tag (e.g. the pharmacy has stock of the exact
 * SKU AND of a generic; the pharmacist may still want to know).
 * It's de-normalised into the `tags` array for convenient UI
 * rendering but lives as a separate boolean for programmatic checks.
 */
export function computeItemAvailability(
  input: ComputeItemAvailabilityInput,
): PreparationItemAvailability {
  const {
    item,
    exactStock,
    genericAlternatives,
    hasPendingSupplierOrder,
    expectedRestockDate,
  } = input;

  const prescribed = item.prescribedQuantity;
  const available = exactStock?.quantityAvailable ?? 0;
  const reorderThreshold = exactStock?.reorderThreshold ?? 0;
  const isDiscontinued =
    exactStock?.availabilityStatus === "not_stocked_anymore";

  let primaryTag: PreparationPrimaryTag;
  if (isDiscontinued) {
    primaryTag = "discontinued_or_unavailable";
  } else if (available <= 0) {
    primaryTag = hasPendingSupplierOrder ? "under_order" : "out_of_stock";
  } else if (available < prescribed) {
    primaryTag = "partially_available";
  } else if (available - prescribed < reorderThreshold) {
    primaryTag = "low_stock";
  } else {
    primaryTag = "in_stock";
  }

  const hasGenericAlternative = genericAlternatives.length > 0;

  const tags: PreparationAvailabilityTag[] = [primaryTag];
  if (hasGenericAlternative) tags.push("generic_available");

  const exactStockDto: PreparationExactStock | null = exactStock == null
    ? null
    : {
      stockItemId: exactStock.id,
      quantityAvailable: exactStock.quantityAvailable,
      reorderThreshold: exactStock.reorderThreshold,
      expiryDate: exactStock.expiryDate,
      unitCost: exactStock.unitCost,
      salePrice: exactStock.salePrice,
      reimbursementRate: exactStock.reimbursementRate,
    };

  const genericDtos: PreparationGenericAlternative[] = genericAlternatives.map(
    (g) => ({
      stockItemId: g.id,
      medicationCode: g.medicationCode,
      medicationCodeSystem: g.medicationCodeSystem,
      medicationName: g.medicationName,
      activeSubstance: g.activeSubstance,
      quantityAvailable: g.quantityAvailable,
      unitCost: g.unitCost,
      salePrice: g.salePrice,
      reimbursementRate: g.reimbursementRate,
    }),
  );

  const stockMatchSource = resolveStockMatchSource(exactStock, isDiscontinued);
  const batchExpired = exactStock != null && isBatchExpired(exactStock.expiryDate);

  return {
    prescriptionItemId: item.id,
    medicationCode: item.medicationCode,
    medicationCodeSystem: item.medicationCodeSystem,
    medicationName: item.medicationName,
    prescribedQuantity: prescribed,
    dosageSummary: formatDosageSummary(item),
    primaryTag,
    tags,
    hasGenericAlternative,
    hasPendingSupplierOrder,
    stockMatchSource,
    batchExpired,
    exactStock: exactStockDto,
    genericAlternatives: genericDtos,
    expectedRestockDate,
  };
}

/**
 * Roll-up status for the entire prescription. A pharmacy is "ready
 * to assemble" when every line is dispensable right now — i.e.
 * `in_stock` or `low_stock` (low_stock means we can still fulfil
 * the prescribed qty, we just need to re-order soon). Anything else
 * needs the pharmacist's attention (substitute / wait for restock /
 * cancel the line).
 */
export function computeOverallStatus(
  items: ReadonlyArray<PreparationItemAvailability>,
): "ready_to_assemble" | "needs_attention" {
  if (items.length === 0) return "needs_attention";
  for (const it of items) {
    if (it.primaryTag !== "in_stock" && it.primaryTag !== "low_stock") {
      return "needs_attention";
    }
  }
  return "ready_to_assemble";
}
