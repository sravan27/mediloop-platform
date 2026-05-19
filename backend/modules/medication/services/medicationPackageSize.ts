/**
 * Package size resolution for refill depletion — no DB imports.
 */

export interface PackageSizeResolution {
  boxSize: number | null;
  unit: string | null;
  source: "catalog" | "prescription_item" | "fallback";
}

export function resolvePackageSizeForRefillCalculation(input: {
  catalogBoxSize?: number | null;
  catalogUnit?: string | null;
  packageUnitCount?: number | null;
  prescribedQuantity?: number | null;
  prescribedUnit?: string | null;
  itemBoxSize?: number | null;
}): PackageSizeResolution {
  if (input.packageUnitCount != null && input.packageUnitCount > 0) {
    return {
      boxSize: input.packageUnitCount,
      unit: input.catalogUnit ?? input.prescribedUnit ?? null,
      source: "catalog",
    };
  }
  if (input.catalogBoxSize != null && input.catalogBoxSize > 0) {
    return {
      boxSize: input.catalogBoxSize,
      unit: input.catalogUnit ?? input.prescribedUnit ?? null,
      source: "catalog",
    };
  }
  if (input.itemBoxSize != null && input.itemBoxSize > 0) {
    return {
      boxSize: input.itemBoxSize,
      unit: input.prescribedUnit ?? null,
      source: "prescription_item",
    };
  }
  if (input.prescribedQuantity != null && input.prescribedQuantity > 0) {
    return {
      boxSize: input.prescribedQuantity,
      unit: input.prescribedUnit ?? null,
      source: "fallback",
    };
  }
  return { boxSize: null, unit: null, source: "fallback" };
}
