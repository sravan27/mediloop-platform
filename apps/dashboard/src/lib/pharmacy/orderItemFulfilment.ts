import type {
  ApiPharmacyOrderItem,
  FulfilmentKind,
} from "@/services/pharmacyApi";

/** Mirrors backend `PharmacyOrderItemStatus` on assembled basket lines. */
export type PharmacyOrderItemStatus =
  | "selected"
  | "unavailable"
  | "ordered_from_supplier"
  | "substituted"
  | "deferred"
  | "cancelled"
  | "dispensed";

/** Derive UI fulfilment kind from persisted order item fields. */
export function fulfilmentKindFromOrderItem(
  item: Pick<
    ApiPharmacyOrderItem,
    "fulfilmentKind" | "status" | "isGenericSubstitution"
  >,
): FulfilmentKind {
  if (item.fulfilmentKind) return item.fulfilmentKind;

  const status = item.status as PharmacyOrderItemStatus;
  switch (status) {
    case "substituted":
      return "generic";
    case "unavailable":
      return "unavailable";
    case "deferred":
      return "deferred";
    case "selected":
      return item.isGenericSubstitution ? "generic" : "exact";
    default:
      return "exact";
  }
}
