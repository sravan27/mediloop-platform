import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  invalidatePharmacyStockQueries,
  PHARMACY_STOCK_QUERY_ROOT,
} from "./pharmacyStockQueries";

describe("pharmacyStockQueries", () => {
  it("invalidates summary and list queries under the shared stock root", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    await invalidatePharmacyStockQueries(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...PHARMACY_STOCK_QUERY_ROOT],
    });
  });
});
