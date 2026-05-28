/** Legacy supplier finder ordering: category relevance → geography → name ASC. */

export interface SupplierSortableRow {
  id: string;
  companyName?: string;
  categories?: string[];
  country?: string;
  categoryRelevance?: number;
  geographyMatch?: boolean;
}

function categoryRelevanceScore(
  row: SupplierSortableRow,
  categoryFilter?: string[],
): number {
  if (!categoryFilter?.length) return 1;
  const cats = (row.categories ?? []).map((c) => c.toLowerCase());
  const filters = categoryFilter.map((c) => c.toLowerCase());
  const hits = filters.filter((f) =>
    cats.some((c) => c.includes(f) || f.includes(c))
  ).length;
  return hits / filters.length;
}

export function sortSuppliersLegacy<T extends SupplierSortableRow>(
  suppliers: T[],
  options: { categoryFilter?: string[]; countryCode?: string } = {},
): T[] {
  const country = options.countryCode?.trim().toUpperCase();
  return [...suppliers].sort((a, b) => {
    const catA = a.categoryRelevance ?? categoryRelevanceScore(
      a,
      options.categoryFilter,
    );
    const catB = b.categoryRelevance ?? categoryRelevanceScore(
      b,
      options.categoryFilter,
    );
    if (catB !== catA) return catB - catA;

    const geoA = country
      ? (a.country ?? "").toUpperCase() === country
      : a.geographyMatch !== false;
    const geoB = country
      ? (b.country ?? "").toUpperCase() === country
      : b.geographyMatch !== false;
    if (geoA !== geoB) return geoA ? -1 : 1;

    return (a.companyName ?? "").localeCompare(b.companyName ?? "", undefined, {
      sensitivity: "base",
    });
  });
}
