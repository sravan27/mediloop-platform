import type { QueryClient } from "@tanstack/react-query";

/** Shared React Query prefix for pharmacy inventory list + summary stats. */
export const PHARMACY_STOCK_QUERY_ROOT = ["pharmacy", "stock"] as const;

export function invalidatePharmacyStockQueries(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: [...PHARMACY_STOCK_QUERY_ROOT] });
}
