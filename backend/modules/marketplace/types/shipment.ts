export const SHIPMENT_STATUSES = [
  "pending",
  "ready_for_dispatch",
  "dispatched",
  "in_transit",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type ShipmentStatus = typeof SHIPMENT_STATUSES[number];

export const DELIVERY_METHODS = [
  "pickup",
  "local_delivery",
  "carrier_delivery",
] as const;

export type DeliveryMethod = typeof DELIVERY_METHODS[number];

/** PR-11 simplified transitions; invalid paths return 409. */
export const SHIPMENT_TRANSITIONS: Record<
  ShipmentStatus,
  readonly ShipmentStatus[]
> = {
  pending: ["ready_for_dispatch", "cancelled"],
  ready_for_dispatch: ["dispatched", "cancelled"],
  dispatched: ["in_transit", "delivered", "failed"],
  in_transit: ["delivered", "failed"],
  delivered: [],
  failed: [],
  cancelled: [],
};

export type ShippingAddressSnapshot = {
  fullName: string;
  phone: string | null;
  email: string | null;
  addressLine1: string;
  addressLine2: string | null;
  postalCode: string;
  city: string;
  region: string | null;
  country: string;
  deliveryInstructions: string | null;
};

export type ShippingAddressInput = ShippingAddressSnapshot;

export type BuyerShipmentStatusResponse = {
  status: ShipmentStatus;
  buyerStatusLabel: string;
  deliveryMethod: DeliveryMethod;
};

export type SellerShipmentResponse = {
  id: string;
  orderId: string;
  sellerFulfilmentId: string;
  status: ShipmentStatus;
  deliveryMethod: DeliveryMethod;
  carrierName: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  readyAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  orderReference: string;
  shippingAddress: ShippingAddressSnapshot | null;
};

export function buyerShipmentStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Preparing shipment";
    case "ready_for_dispatch":
      return "Ready for dispatch";
    case "dispatched":
      return "Dispatched";
    case "in_transit":
      return "In transit";
    case "delivered":
      return "Delivered";
    case "failed":
      return "Delivery failed";
    case "cancelled":
      return "Delivery cancelled";
    default:
      return "Processing delivery";
  }
}

export function normalizeDeliveryMethod(raw: unknown): DeliveryMethod {
  const value = String(raw ?? "carrier_delivery").trim();
  if (value === "pickup" || value === "local_delivery") return value;
  return "carrier_delivery";
}
