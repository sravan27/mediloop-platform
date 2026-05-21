import { Badge } from "@/components/ui/badge";
import {
  MEDICATION_CATALOG_CATEGORIES,
  type MedicationCatalogSegment,
} from "@/lib/pharmacy/medicationCatalogBrowseLogic";
import type { MedicationCatalogFacets } from "@/services/pharmacyMedicationCatalogApi";

export type MedicationCatalogCategoryNavProps = {
  selectedSegment: MedicationCatalogSegment | undefined;
  onSelectSegment: (segment: MedicationCatalogSegment | undefined) => void;
  facets: MedicationCatalogFacets | undefined;
  facetsLoading?: boolean;
};

function formatCount(value: number | undefined, loading?: boolean): string {
  if (loading) return "…";
  if (value === undefined) return "—";
  return value.toLocaleString();
}

export function MedicationCatalogCategoryNav({
  selectedSegment,
  onSelectSegment,
  facets,
  facetsLoading,
}: MedicationCatalogCategoryNavProps) {
  const countFor = (segment: MedicationCatalogSegment): number | undefined => {
    if (!facets) return undefined;
    return segment === "pharmacy" ? facets.pharmacy : facets.parapharmacy;
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-medium text-gray-900">Categories</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatCount(facets?.total, facetsLoading)} products in catalog
        </p>
      </div>

      <div className="space-y-2">
        {MEDICATION_CATALOG_CATEGORIES.map((category) => {
          const isSelected = selectedSegment === category.segment;
          const count = countFor(category.segment);

          return (
            <button
              key={category.segment}
              type="button"
              onClick={() =>
                onSelectSegment(isSelected ? undefined : category.segment)
              }
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                isSelected
                  ? "border-2 border-teal-500 bg-gradient-to-r from-teal-50 to-cyan-50"
                  : "border-gray-200 bg-white hover:border-teal-300 hover:bg-teal-50"
              }`}
            >
              <span className="text-2xl" aria-hidden>
                {category.icon}
              </span>
              <span
                className={`flex-1 text-sm ${
                  isSelected ? "font-medium text-teal-700" : "text-gray-700"
                }`}
              >
                {category.label}
              </span>
              <Badge
                variant="secondary"
                className="bg-gray-200 text-xs text-gray-700"
              >
                {formatCount(count, facetsLoading)}
              </Badge>
            </button>
          );
        })}
      </div>

      {facets && facets.marketplaceEligible > 0 ? (
        <p className="text-xs text-muted-foreground">
          {facets.marketplaceEligible.toLocaleString()} marketplace-eligible in
          current scope
        </p>
      ) : null}
    </div>
  );
}
