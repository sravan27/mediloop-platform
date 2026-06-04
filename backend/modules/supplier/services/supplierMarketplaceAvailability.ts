/**
 * Supplier catalog → public marketplace availability rules.
 *
 * Source of truth: `b2b_supplier_products.available_quantity` and
 * `availability_status`. No parallel inventory subsystem.
 *
 * Nullable quantity: when `available_quantity` is null, marketplace
 * availability follows `availability_status` only (no numeric cap).
 */

import type { B2bProductAvailabilityStatus } from "../types/b2bSupplierProduct.ts";

export const SUPPLIER_LOW_STOCK_THRESHOLD = 10;

export type PublicSupplierAvailabilityLabel =
  | "available"
  | "limited"
  | "out_of_stock"
  | "discontinued";

export interface SupplierCatalogAvailabilityInput {
  availableQuantity: number | null;
  availabilityStatus: B2bProductAvailabilityStatus;
}

export interface ResolvedSupplierMarketplaceAvailability {
  effectiveStatus: B2bProductAvailabilityStatus;
  publicLabel: PublicSupplierAvailabilityLabel;
  isPubliclyAvailable: boolean;
  /** Floor of known quantity; null when quantity unknown (no cap). */
  maxPurchasableQuantity: number | null;
}

export function parseAvailableQuantity(
  raw: string | number | null | undefined,
): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Derive B2B availability_status from a known quantity.
 * Returns null when quantity is unknown (caller keeps explicit status).
 */
export function deriveAvailabilityStatusFromQuantity(
  availableQuantity: number | null | undefined,
  lowStockThreshold = SUPPLIER_LOW_STOCK_THRESHOLD,
): B2bProductAvailabilityStatus | null {
  if (availableQuantity == null) return null;
  if (availableQuantity <= 0) return "out_of_stock";
  if (availableQuantity < lowStockThreshold) return "limited";
  return "available";
}

export function resolveSupplierMarketplaceAvailability(
  input: SupplierCatalogAvailabilityInput,
  options?: { lowStockThreshold?: number },
): ResolvedSupplierMarketplaceAvailability {
  const threshold = options?.lowStockThreshold ?? SUPPLIER_LOW_STOCK_THRESHOLD;

  if (input.availabilityStatus === "discontinued") {
    return {
      effectiveStatus: "discontinued",
      publicLabel: "discontinued",
      isPubliclyAvailable: false,
      maxPurchasableQuantity: 0,
    };
  }

  if (input.availableQuantity != null) {
    const qty = input.availableQuantity;
    if (qty <= 0) {
      return {
        effectiveStatus: "out_of_stock",
        publicLabel: "out_of_stock",
        isPubliclyAvailable: false,
        maxPurchasableQuantity: 0,
      };
    }
    const derived = qty < threshold ? "limited" : "available";
    return {
      effectiveStatus: derived,
      publicLabel: derived,
      isPubliclyAvailable: true,
      maxPurchasableQuantity: Math.floor(qty),
    };
  }

  if (input.availabilityStatus === "out_of_stock") {
    return {
      effectiveStatus: "out_of_stock",
      publicLabel: "out_of_stock",
      isPubliclyAvailable: false,
      maxPurchasableQuantity: 0,
    };
  }

  if (input.availabilityStatus === "limited") {
    return {
      effectiveStatus: "limited",
      publicLabel: "limited",
      isPubliclyAvailable: true,
      maxPurchasableQuantity: null,
    };
  }

  return {
    effectiveStatus: "available",
    publicLabel: "available",
    isPubliclyAvailable: true,
    maxPurchasableQuantity: null,
  };
}

/** SQL fragment — alias `p` must be `b2b_supplier_products`. */
export const SUPPLIER_CATALOG_PUBLIC_AVAILABILITY_SQL = `
  p.status = 'active'
  AND p.availability_status <> 'discontinued'
  AND p.availability_status <> 'out_of_stock'
  AND (p.available_quantity IS NULL OR p.available_quantity > 0)
`;
