import type { DeliveryMethod } from "./shipment.ts";

export type DeliveryPricingRuleRow = {
  id: string;
  country: string;
  region: string | null;
  deliveryMethod: DeliveryMethod;
  baseFeeAmount: number;
  perKmAmount: number | null;
  freeDeliveryThresholdAmount: number | null;
  currency: string;
  isActive: boolean;
  priority: number;
  validFrom: string | null;
  validUntil: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DeliveryQuoteResponse = {
  orderId: string;
  deliveryMethod: DeliveryMethod;
  currency: string;
  deliveryFeeAmount: number;
  freeDeliveryApplied: boolean;
  ruleId: string | null;
  sellerBreakdown: [];
};

export type SupplierDeliveryCapabilitiesResponse = {
  sellerTenantId: string;
  pickupEnabled: boolean;
  localDeliveryEnabled: boolean;
  carrierDeliveryEnabled: boolean;
  localDeliveryRadiusKm: number | null;
  freeDeliveryThresholdOverrideAmount: number | null;
  updatedAt: string;
};

export type DeliveryQuoteAddressInput = {
  country: string;
  postalCode: string;
  city: string;
  region?: string | null;
};

export function normalizeDeliveryCountry(raw: unknown): string {
  const value = String(raw ?? "LU").trim().toUpperCase();
  return value.length === 2 ? value : "LU";
}

export function deliveryMethodLabel(method: DeliveryMethod): string {
  switch (method) {
    case "pickup":
      return "Pickup";
    case "local_delivery":
      return "Local delivery";
    case "carrier_delivery":
      return "Carrier delivery";
    default:
      return "Delivery";
  }
}

export function parseDeliveryMethod(raw: unknown): DeliveryMethod {
  const value = String(raw ?? "").trim();
  if (value === "pickup" || value === "local_delivery" || value === "carrier_delivery") {
    return value;
  }
  throw new Error("invalid_delivery_method");
}

export function capabilityFieldForMethod(
  method: DeliveryMethod,
): "pickup_enabled" | "local_delivery_enabled" | "carrier_delivery_enabled" {
  switch (method) {
    case "pickup":
      return "pickup_enabled";
    case "local_delivery":
      return "local_delivery_enabled";
    case "carrier_delivery":
      return "carrier_delivery_enabled";
  }
}
