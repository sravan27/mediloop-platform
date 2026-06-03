import type {
  ApiPreparationItemAvailability,
  FulfilmentKind,
} from "@/services/pharmacyApi";

export interface AssembleLineStockContext {
  fulfilmentKind: FulfilmentKind;
  quantity: string;
  stockItemId: string | null;
}

export interface AssembleLineStockAvailability {
  /** Units on hand for the current fulfilment choice; null when not applicable. */
  available: number | null;
  /** True when the entered quantity exceeds available stock. */
  exceedsStock: boolean;
  /** Parsed basket quantity (0 when empty/invalid). */
  requestedQuantity: number;
}

/** Stock on hand for exact fulfilment (matched prescription code). */
export function exactStockAvailable(
  item: ApiPreparationItemAvailability,
): number {
  return item.exactStock?.quantityAvailable ?? 0;
}

/** Stock on hand for the selected generic alternative, if any. */
export function genericStockAvailable(
  item: ApiPreparationItemAvailability,
  stockItemId: string | null,
): number | null {
  if (!stockItemId) return null;
  const alt = item.genericAlternatives.find(
    (a) => a.stockItemId === stockItemId,
  );
  return alt?.quantityAvailable ?? 0;
}

export function evaluateAssembleLineStock(
  item: ApiPreparationItemAvailability,
  ctx: AssembleLineStockContext,
): AssembleLineStockAvailability {
  const requestedQuantity = ctx.quantity === ""
    ? 0
    : Number.parseFloat(ctx.quantity);
  const qty = Number.isFinite(requestedQuantity) && requestedQuantity >= 0
    ? requestedQuantity
    : 0;

  if (
    ctx.fulfilmentKind === "unavailable" ||
    ctx.fulfilmentKind === "deferred"
  ) {
    return { available: null, exceedsStock: false, requestedQuantity: qty };
  }

  if (ctx.fulfilmentKind === "generic") {
    const available = genericStockAvailable(item, ctx.stockItemId);
    return {
      available,
      exceedsStock: available != null && qty > 0 && qty > available,
      requestedQuantity: qty,
    };
  }

  const available = exactStockAvailable(item);
  return {
    available,
    exceedsStock: qty > 0 && qty > available,
    requestedQuantity: qty,
  };
}

export function assembleStockWarningMessage(
  item: ApiPreparationItemAvailability,
  evaluation: AssembleLineStockAvailability,
): string | null {
  if (!evaluation.exceedsStock || evaluation.available == null) return null;

  if (evaluation.available === 0) {
    return `No matching stock batch for ${item.medicationCodeSystem}:${item.medicationCode}. Add inventory or choose unavailable / generic before requesting payment.`;
  }

  return `Requested quantity (${evaluation.requestedQuantity}) exceeds stock on hand (${evaluation.available}). Only ${evaluation.available} unit(s) remain — reduce the quantity or update inventory.`;
}
