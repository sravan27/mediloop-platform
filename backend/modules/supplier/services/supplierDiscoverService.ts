import { processSupplierFinderPositioning } from "../../positioning/services/supplierFinderPositioningService.ts";
import type { SupplierFinderInputItem } from "../../positioning/types/supplierFinderPositioning.ts";
import { supplierDiscoverRepository } from "../repositories/supplierDiscoverRepository.ts";
import type {
  SupplierDiscoverFilters,
  SupplierDiscoverItem,
  SupplierDiscoverResponse,
  SupplierDiscoverRow,
} from "../types/supplierDiscover.ts";
import {
  collectSupplierCategories,
  filterSupplierDiscoverRows,
} from "./supplierDiscoverEligibility.ts";

function toFinderInput(row: SupplierDiscoverRow): SupplierFinderInputItem {
  return {
    id: row.supplierId,
    companyName: row.companyName,
    categories: row.categories,
    country: row.country,
    region: row.region,
    isActive: true,
    hasActiveCatalog: row.hasActiveCatalog,
    marketplaceParticipation: row.marketplaceParticipation,
    otcCatalogAvailable: row.otcCatalogAvailable,
    fulfilmentReliability: row.hasActiveCatalog ? 0.8 : 0.35,
  };
}

function toDiscoverItem(
  row: SupplierDiscoverRow,
  positioned: {
    positioning: SupplierDiscoverItem["positioning"];
  },
): SupplierDiscoverItem {
  const label = positioned.positioning?.sponsoredLabel ?? null;
  const labels = positioned.positioning?.labels ?? [];
  const featured = label === "featured" || labels.includes("Featured");

  return {
    supplierId: row.supplierId,
    companyName: row.companyName,
    legalName: row.legalName,
    tradingName: row.tradingName,
    logoUrl: row.logoUrl,
    categories: row.categories,
    country: row.country,
    region: row.region,
    deliveryCapabilities: row.deliveryCapabilities,
    fulfilmentIndicators: row.fulfilmentIndicators,
    marketplaceParticipation: row.marketplaceParticipation,
    otcCatalogAvailable: row.otcCatalogAvailable,
    featured,
    visibility: {
      sponsoredLabel: label,
      labels,
      campaignId: positioned.positioning?.campaignId ?? null,
    },
    positioning: positioned.positioning,
    contactEmail: row.contactEmail,
    orderingAvailable: false,
  };
}

export class SupplierDiscoverService {
  async discover(
    filters: SupplierDiscoverFilters,
    options: { allowDebug?: boolean } = {},
  ): Promise<SupplierDiscoverResponse> {
    const allRows = await supplierDiscoverRepository.listDiscoverable();
    const filtered = filterSupplierDiscoverRows(allRows, filters);

    const categoryFilter = filters.category?.trim()
      ? [filters.category.trim()]
      : undefined;

    const positioningResult = await processSupplierFinderPositioning(
      {
        suppliers: filtered.map(toFinderInput),
        searchQuery: filters.searchQuery,
        countryCode: filters.country,
        categoryFilter,
      },
      { allowDebug: options.allowDebug },
    );

    const rowById = new Map(filtered.map((r) => [r.supplierId, r]));
    const suppliers: SupplierDiscoverItem[] = [];

    for (const positioned of positioningResult.suppliers) {
      const row = rowById.get(positioned.id);
      if (!row) continue;
      const item = toDiscoverItem(row, { positioning: positioned.positioning });
      if (filters.featuredOnly && !item.featured) continue;
      suppliers.push(item);
    }

    const featuredSuppliers = suppliers.filter((s) =>
      s.visibility.sponsoredLabel === "featured" ||
      s.visibility.labels.includes("Featured")
    );

    return {
      sortMode: positioningResult.sortMode,
      shadowMode: positioningResult.shadowMode,
      applyMode: positioningResult.applyMode,
      suppliers,
      featuredSuppliers,
      categories: collectSupplierCategories(allRows),
      positioningDebug: options.allowDebug
        ? positioningResult.positioningDebug
        : undefined,
      comparisonSummary: options.allowDebug
        ? positioningResult.comparisonSummary
        : undefined,
    };
  }
}

export const supplierDiscoverService = new SupplierDiscoverService();
