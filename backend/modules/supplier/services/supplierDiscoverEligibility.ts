import type { SupplierDiscoverFilters, SupplierDiscoverRow } from "../types/supplierDiscover.ts";

/** Pure eligibility check for tests and documentation (mirrors repository rules). */
export function isSupplierDiscoverEligible(input: {
  supplierTenantStatus: string;
  tenantActive: boolean;
  tenantType: string;
  latestApplicationStatus: string;
}): boolean {
  if (input.supplierTenantStatus !== "active") return false;
  if (!input.tenantActive) return false;
  if (input.tenantType !== "supplier") return false;
  return input.latestApplicationStatus === "tenant_created" ||
    input.latestApplicationStatus === "onboarded";
}

/** Client-side filters applied after DB eligibility (active + onboarded). */
export function filterSupplierDiscoverRows(
  rows: SupplierDiscoverRow[],
  filters: SupplierDiscoverFilters,
): SupplierDiscoverRow[] {
  let result = rows;

  if (filters.country?.trim()) {
    const c = filters.country.trim().toUpperCase();
    result = result.filter((r) => r.country.toUpperCase() === c);
  }

  if (filters.category?.trim()) {
    const cat = filters.category.trim().toLowerCase();
    result = result.filter((r) =>
      r.categories.some((x) =>
        x.toLowerCase().includes(cat) || cat.includes(x.toLowerCase())
      )
    );
  }

  if (filters.marketplaceEnabled) {
    result = result.filter((r) => r.marketplaceParticipation);
  }

  if (filters.expressDelivery) {
    result = result.filter((r) => r.expressDeliveryAvailable);
  }

  if (filters.otcOnly) {
    result = result.filter((r) => r.otcCatalogAvailable);
  }

  if (filters.searchQuery?.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    result = result.filter((r) => {
      const hay = [
        r.companyName,
        r.legalName,
        r.tradingName ?? "",
        ...r.categories,
        r.country,
        r.region ?? "",
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  return result;
}

export function collectSupplierCategories(rows: SupplierDiscoverRow[]): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    for (const c of row.categories) {
      const t = c.trim();
      if (t) set.add(t);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
